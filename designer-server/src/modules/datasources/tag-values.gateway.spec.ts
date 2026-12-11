import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { WebSocket } from 'ws';
import { PrismaService } from '../../database/prisma.service';
import { JwtStrategy } from '../auth/jwt.strategy';
import type { RuntimePublicationService } from '../runtime/runtime-publication.service';
import { TagValuesHub } from './tag-values-hub.service';
import { TAG_VALUES_WS_PATH } from './tag-values.constants';
import { TagValuesGateway, WS_CLOSE_UNAUTHORIZED } from './tag-values.gateway';

const projectId = '10000000-0000-4000-8000-000000000001';
const tagId = '40000000-0000-4000-8000-000000000001';
const user = { id: 'u1', username: 'op', role: 'OPERATOR', sessionId: 's1' };

describe('TagValuesGateway', () => {
  let server: Server;
  let gateway: TagValuesGateway;
  let url: string;
  const jwt = {
    verifyAsync: jest.fn((token: string) =>
      token === 'valid'
        ? Promise.resolve({ sub: 'u1', sid: 's1', exp: Date.now() / 1000 + 60 })
        : Promise.reject(new Error('invalid')),
    ),
  };
  const jwtStrategy = { validate: jest.fn().mockResolvedValue(user) };
  const prisma = {
    projectMember: {
      findUnique: jest.fn().mockResolvedValue({ permission: 'VIEW' }),
    },
  };
  const hub = {
    subscribe: jest.fn().mockResolvedValue(undefined),
    unsubscribe: jest.fn(),
    disconnect: jest.fn(),
    hasSubscription: jest.fn().mockReturnValue(false),
    subscriptionCount: jest.fn().mockReturnValue(0),
    projectIds: jest.fn().mockReturnValue([]),
    revoke: jest.fn(),
  };

  beforeAll(async () => {
    server = createServer();
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}${TAG_VALUES_WS_PATH}`;
    gateway = new TagValuesGateway(
      {
        httpAdapter: { getHttpServer: () => server },
      } as unknown as HttpAdapterHost,
      {
        get: (key: string, fallback?: unknown) =>
          key === 'CORS_ORIGINS' ? 'http://localhost:5173' : fallback,
        getOrThrow: () => 'secret',
      } as unknown as ConfigService,
      jwt as unknown as JwtService,
      jwtStrategy as unknown as JwtStrategy,
      prisma as unknown as PrismaService,
      hub as unknown as TagValuesHub,
      {
        assertPublished: jest.fn().mockResolvedValue(undefined),
      } as unknown as RuntimePublicationService,
    );
    gateway.onApplicationBootstrap();
  });

  afterAll(async () => {
    gateway.onModuleDestroy();
    await new Promise((resolve) => server.close(resolve));
  });

  beforeEach(() => jest.clearAllMocks());

  function open(origin?: string) {
    const socket = new WebSocket(url, origin ? { origin } : {});
    const messages: Array<Record<string, unknown>> = [];
    socket.on('message', (data) => messages.push(JSON.parse(String(data))));
    const closed = new Promise<number>((resolve) =>
      socket.on('close', resolve),
    );
    const opened = new Promise<void>((resolve, reject) => {
      socket.on('open', () => resolve());
      socket.on('error', reject);
    });
    return { socket, messages, closed, opened };
  }

  const until = async (condition: () => boolean) => {
    for (let attempt = 0; attempt < 100 && !condition(); attempt += 1)
      await new Promise((resolve) => setTimeout(resolve, 10));
  };

  it('rejects browsers from origins that are not allowed', async () => {
    const { opened } = open('https://evil.example');
    await expect(opened).rejects.toThrow();
  });

  it('closes connections that subscribe before authenticating', async () => {
    const { socket, opened, closed } = open('http://localhost:5173');
    await opened;
    socket.send(
      JSON.stringify({ type: 'subscribe', id: 1, projectId, tagIds: [tagId] }),
    );
    expect(await closed).toBe(WS_CLOSE_UNAUTHORIZED);
    expect(hub.subscribe).not.toHaveBeenCalled();
  });

  it('closes connections with an invalid token', async () => {
    const { socket, opened, closed } = open();
    await opened;
    socket.send(JSON.stringify({ type: 'auth', token: 'forged' }));
    expect(await closed).toBe(WS_CLOSE_UNAUTHORIZED);
  });

  it('closes connections whose session was revoked', async () => {
    jwtStrategy.validate.mockRejectedValueOnce(new UnauthorizedException());
    const { socket, opened, closed } = open();
    await opened;
    socket.send(JSON.stringify({ type: 'auth', token: 'valid' }));
    expect(await closed).toBe(WS_CLOSE_UNAUTHORIZED);
  });

  it('subscribes an authenticated project member', async () => {
    const { socket, opened, messages } = open('http://localhost:5173');
    await opened;
    socket.send(JSON.stringify({ type: 'auth', token: 'valid' }));
    await until(() => messages.length > 0);
    expect(messages[0]).toEqual({ type: 'ready' });

    socket.send(
      JSON.stringify({
        type: 'subscribe',
        id: 1,
        projectId,
        tagIds: [tagId],
        consumer: 'runtime',
        mode: 'live',
      }),
    );
    await until(() => hub.subscribe.mock.calls.length > 0);

    expect(hub.subscribe).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        id: 1,
        projectId,
        tagIds: [tagId],
        consumer: 'runtime',
      }),
    );
    socket.close();
  });

  it('refuses projects the user is not a member of', async () => {
    prisma.projectMember.findUnique.mockResolvedValueOnce(null);
    const { socket, opened, messages } = open();
    await opened;
    socket.send(JSON.stringify({ type: 'auth', token: 'valid' }));
    socket.send(
      JSON.stringify({ type: 'subscribe', id: 2, projectId, tagIds: [tagId] }),
    );
    await until(() => messages.length > 1);

    expect(messages[1]).toEqual(
      expect.objectContaining({ type: 'error', id: 2, code: 'FORBIDDEN' }),
    );
    expect(hub.subscribe).not.toHaveBeenCalled();
    socket.close();
  });

  it('validates subscriptions like the HTTP endpoint', async () => {
    const { socket, opened, messages } = open();
    await opened;
    socket.send(JSON.stringify({ type: 'auth', token: 'valid' }));
    socket.send(
      JSON.stringify({
        type: 'subscribe',
        id: 3,
        projectId,
        tagIds: ['not-a-uuid'],
        extra: true,
      }),
    );
    await until(() => messages.length > 1);

    expect(messages[1]).toEqual(
      expect.objectContaining({ type: 'error', id: 3, code: 'BAD_REQUEST' }),
    );
    expect(hub.subscribe).not.toHaveBeenCalled();
    socket.close();
  });
});
