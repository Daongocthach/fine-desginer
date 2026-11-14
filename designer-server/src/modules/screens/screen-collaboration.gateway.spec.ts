import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { ConfigService } from '@nestjs/config';
import { HttpAdapterHost } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { WebSocket } from 'ws';
import { PrismaService } from '../../database/prisma.service';
import { JwtStrategy } from '../auth/jwt.strategy';
import {
  COLLAB_WS_CLOSE_UNAUTHORIZED,
  SCREEN_COLLAB_WS_PATH,
  ScreenCollaborationGateway,
} from './screen-collaboration.gateway';
import { ScreenDesignEvents } from './screen-design-events.service';
import { ProjectChangeEvents } from '../../common/realtime/project-changes';

const projectId = '10000000-0000-4000-8000-000000000001';
const screenId = '50000000-0000-4000-8000-000000000001';
const foreignScreenId = '50000000-0000-4000-8000-000000000002';

/** token → user; members: editor (EDIT), viewer (VIEW); stranger has no membership. */
const ENGINEER = { role: 'ENGINEER', permissions: ['designer.access'] };
const users: Record<
  string,
  { id: string; role: string; permissions?: string[] }
> = {
  'valid-editor': { id: 'u-editor', ...ENGINEER },
  'valid-editor2': { id: 'u-editor2', ...ENGINEER },
  'valid-viewer': { id: 'u-viewer', ...ENGINEER },
  'valid-operator': { id: 'u-operator', role: 'OPERATOR' },
};
const memberships: Record<string, string> = {
  'u-editor': 'EDIT',
  'u-editor2': 'ADMIN',
  'u-viewer': 'VIEW',
  'u-operator': 'EDIT',
};

type Message = Record<string, unknown> & { type: string };

class Client {
  readonly messages: Message[] = [];
  private waiters: Array<() => void> = [];
  closeCode?: number;

  constructor(readonly socket: WebSocket) {
    socket.on('message', (data: Buffer) => {
      this.messages.push(JSON.parse(data.toString()) as Message);
      this.waiters.splice(0).forEach((wake) => wake());
    });
    socket.on('close', (code) => {
      this.closeCode = code;
      this.waiters.splice(0).forEach((wake) => wake());
    });
  }

  send(message: Record<string, unknown>) {
    this.socket.send(JSON.stringify(message));
  }

  /** Resolves with the first (not yet taken) message of `type`. */
  async next(type: string, timeoutMs = 2_000): Promise<Message> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const index = this.messages.findIndex((message) => message.type === type);
      if (index >= 0) return this.messages.splice(index, 1)[0];
      if (this.closeCode !== undefined || Date.now() > deadline)
        throw new Error(`No ${type} message (closed: ${this.closeCode})`);
      await new Promise<void>((resolve) => {
        this.waiters.push(resolve);
        setTimeout(resolve, 50);
      });
    }
  }

  async closed(): Promise<number> {
    while (this.closeCode === undefined)
      await new Promise<void>((resolve) => this.waiters.push(resolve));
    return this.closeCode;
  }
}

describe('ScreenCollaborationGateway', () => {
  let http: Server;
  let url: string;
  let gateway: ScreenCollaborationGateway;
  const events = new ScreenDesignEvents();
  const projectChanges = new ProjectChangeEvents();
  const clients: Client[] = [];

  const config = {
    get: (key: string, fallback?: unknown) =>
      key === 'CORS_ORIGINS' ? 'http://localhost:5173' : fallback,
    getOrThrow: () => 'secret',
  } as unknown as ConfigService;
  const jwt = {
    verifyAsync: jest.fn((token: string) =>
      users[token]
        ? Promise.resolve({
            sub: token,
            sid: 's1',
            exp: Date.now() / 1000 + 60,
          })
        : Promise.reject(new Error('invalid')),
    ),
  } as unknown as JwtService;
  const jwtStrategy = {
    validate: jest.fn(({ sub }: { sub: string }) =>
      Promise.resolve({
        permissions: [],
        ...users[sub],
        username: sub,
        sessionId: 's1',
      }),
    ),
  } as unknown as JwtStrategy;
  const prisma = {
    screen: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(
          where.id === screenId
            ? { projectId }
            : where.id === foreignScreenId
              ? { projectId: '10000000-0000-4000-8000-000000000009' }
              : null,
        ),
      ),
    },
    projectMember: {
      findUnique: jest.fn(
        ({
          where,
        }: {
          where: { projectId_userId: { projectId: string; userId: string } };
        }) => {
          const { projectId: project, userId } = where.projectId_userId;
          const permission = memberships[userId];
          return Promise.resolve(
            project === projectId && permission ? { permission } : null,
          );
        },
      ),
    },
    user: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve({
          username: where.id,
          displayName: `Name ${where.id}`,
        }),
      ),
    },
  } as unknown as PrismaService;

  beforeAll(async () => {
    http = createServer();
    await new Promise<void>((resolve) => http.listen(0, resolve));
    url = `ws://127.0.0.1:${(http.address() as AddressInfo).port}${SCREEN_COLLAB_WS_PATH}`;
    const adapterHost = {
      httpAdapter: { getHttpServer: () => http },
    } as unknown as HttpAdapterHost;
    gateway = new ScreenCollaborationGateway(
      adapterHost,
      config,
      jwt,
      jwtStrategy,
      prisma,
      events,
      projectChanges,
    );
    gateway.onApplicationBootstrap();
  });

  afterEach(async () => {
    for (const client of clients.splice(0)) client.socket.close();
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  afterAll(async () => {
    gateway.onModuleDestroy();
    await new Promise<void>((resolve) => http.close(() => resolve()));
  });

  async function connect(token?: string): Promise<Client> {
    const socket = new WebSocket(url);
    const client = new Client(socket);
    clients.push(client);
    await new Promise<void>((resolve, reject) => {
      socket.once('open', () => resolve());
      socket.once('error', reject);
    });
    if (token) {
      client.send({ type: 'auth', token });
      await client.next('ready');
    }
    return client;
  }

  async function join(token: string, locale = 'vi') {
    const client = await connect(token);
    client.send({ type: 'join', screenId, locale });
    const joined = await client.next('joined');
    return { client, joined };
  }

  it('closes connections with an invalid token', async () => {
    const client = await connect();
    client.send({ type: 'auth', token: 'bad' });
    expect(await client.closed()).toBe(COLLAB_WS_CLOSE_UNAUTHORIZED);
  });

  it('refuses messages before authentication', async () => {
    const client = await connect();
    client.send({ type: 'join', screenId });
    expect(await client.closed()).toBe(COLLAB_WS_CLOSE_UNAUTHORIZED);
  });

  it('refuses screens of projects the user is not a member of', async () => {
    const client = await connect('valid-editor');
    client.send({ type: 'join', screenId: foreignScreenId, locale: 'vi' });
    expect(await client.next('error')).toMatchObject({ code: 'FORBIDDEN' });
    expect(gateway.peersOf(foreignScreenId)).toEqual([]);
  });

  it('announces peers, relays cursors, selections and changes in order with acks', async () => {
    const a = await join('valid-editor');
    expect(a.joined).toMatchObject({ canEdit: true, peers: [] });
    const b = await join('valid-editor2');
    expect(b.joined.peers).toEqual([
      expect.objectContaining({
        peerId: a.joined.peerId,
        userId: 'u-editor',
        displayName: 'Name u-editor',
        locale: 'vi',
      }),
    ]);
    expect(await a.client.next('peer-joined')).toMatchObject({
      peer: { peerId: b.joined.peerId, userId: 'u-editor2' },
    });

    a.client.send({ type: 'cursor', x: 10, y: 20 });
    expect(await b.client.next('cursor')).toEqual({
      type: 'cursor',
      peerId: a.joined.peerId,
      x: 10,
      y: 20,
    });
    a.client.send({ type: 'selection', ids: ['w1'] });
    expect(await b.client.next('selection')).toMatchObject({ ids: ['w1'] });

    a.client.send({
      type: 'changes',
      clientSeq: 1,
      locale: 'vi',
      patches: [{ id: 'w1', fields: { x: 5 } }],
    });
    a.client.send({
      type: 'changes',
      clientSeq: 2,
      locale: 'vi',
      remove: ['w2'],
    });
    const first = await b.client.next('changes');
    const second = await b.client.next('changes');
    expect(first).toMatchObject({
      peerId: a.joined.peerId,
      patches: [{ id: 'w1', fields: { x: 5 } }],
    });
    expect(second).toMatchObject({ remove: ['w2'] });
    expect(await a.client.next('ack')).toEqual({ type: 'ack', clientSeq: 1 });
    expect(await a.client.next('ack')).toEqual({ type: 'ack', clientSeq: 2 });
    // The sender does not get its own changes back.
    expect(
      a.client.messages.some((message) => message.type === 'changes'),
    ).toBe(false);

    b.client.socket.close();
    expect(await a.client.next('peer-left')).toEqual({
      type: 'peer-left',
      peerId: b.joined.peerId,
    });
  });

  it('does not relay changes of viewers and operators', async () => {
    const editor = await join('valid-editor');
    for (const token of ['valid-viewer', 'valid-operator']) {
      const viewer = await join(token);
      expect(viewer.joined.canEdit).toBe(false);
      viewer.client.send({
        type: 'changes',
        clientSeq: 7,
        locale: 'vi',
        remove: ['w1'],
      });
      expect(await viewer.client.next('error')).toMatchObject({
        code: 'FORBIDDEN',
      });
      expect(await viewer.client.next('ack')).toEqual({
        type: 'ack',
        clientSeq: 7,
      });
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      editor.client.messages.some((message) => message.type === 'changes'),
    ).toBe(false);
  });

  it('rejects malformed changes', async () => {
    const a = await join('valid-editor');
    a.client.send({
      type: 'changes',
      clientSeq: 1,
      locale: 'vi',
      add: [{ noId: true }],
    });
    expect(await a.client.next('error')).toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('pushes saved design versions to the peers of the screen', async () => {
    const a = await join('valid-editor');
    events.emitSaved({
      screenId,
      designVersion: 8,
      locale: 'vi',
      clientId: a.joined.peerId as string,
    });
    expect(await a.client.next('saved')).toEqual({
      type: 'saved',
      designVersion: 8,
      locale: 'vi',
      clientId: a.joined.peerId,
      source: null,
    });
  });

  it('pushes project changes to every room of the project only', async () => {
    const a = await join('valid-editor');
    projectChanges.emit({ projectId, scope: 'tags' });
    projectChanges.emit({
      projectId: '10000000-0000-4000-8000-000000000009',
      scope: 'screens',
    });
    expect(await a.client.next('project-changed')).toEqual({
      type: 'project-changed',
      scope: 'tags',
      screenId: null,
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      a.client.messages.some((message) => message.type === 'project-changed'),
    ).toBe(false);
  });

  it('pushes a personal project change to that user only', async () => {
    const a = await join('valid-editor');
    const b = await join('valid-editor2');
    projectChanges.emit({
      projectId,
      scope: 'agent-drafts',
      screenId,
      userId: 'u-editor2',
    });
    expect(await b.client.next('project-changed')).toEqual({
      type: 'project-changed',
      scope: 'agent-drafts',
      screenId,
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      a.client.messages.some((message) => message.type === 'project-changed'),
    ).toBe(false);
  });
});
