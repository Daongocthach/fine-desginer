import { EventEmitter } from 'node:events';
import type { ConfigService } from '@nestjs/config';
import type { HttpAdapterHost } from '@nestjs/core';
import type { JwtService } from '@nestjs/jwt';
import type { PrismaService } from '../../database/prisma.service';
import type { JwtStrategy } from '../auth/jwt.strategy';
import type { RuntimePublicationService } from '../runtime/runtime-publication.service';
import type { TagValuesHub } from './tag-values-hub.service';
import { TagValuesGateway } from './tag-values.gateway';

const projectId = '10000000-0000-4000-8000-000000000001';
const tagId = '40000000-0000-4000-8000-000000000001';
describe('public runtime WebSocket protocol (without network sockets)', () => {
  let gateway: TagValuesGateway;
  let socket: EventEmitter & {
    readyState: number;
    send: jest.Mock;
    close: jest.Mock;
    terminate: jest.Mock;
  };
  const publications = { assertPublished: jest.fn() };
  const hub = {
    hasSubscription: jest.fn().mockReturnValue(false),
    subscriptionCount: jest.fn().mockReturnValue(0),
    subscribe: jest.fn(),
    disconnect: jest.fn(),
  };
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    publications.assertPublished.mockResolvedValue(undefined);
    gateway = new TagValuesGateway(
      {} as HttpAdapterHost,
      {} as ConfigService,
      {} as JwtService,
      {} as JwtStrategy,
      {} as PrismaService,
      hub as unknown as TagValuesHub,
      publications as unknown as RuntimePublicationService,
    );
    socket = Object.assign(new EventEmitter(), {
      readyState: 1,
      send: jest.fn(),
      close: jest.fn(),
      terminate: jest.fn(),
    });
    // Exercise the actual connection/message handler while avoiding OS listen permissions.
    Reflect.get(gateway, 'connected').call(gateway, socket);
  });
  afterEach(() => {
    socket.emit('close');
    jest.useRealTimers();
  });
  async function subscribe(consumer: string) {
    socket.emit(
      'message',
      Buffer.from(
        JSON.stringify({
          type: 'subscribe',
          id: 1,
          projectId,
          tagIds: [tagId],
          mode: 'simulator',
          consumer,
        }),
      ),
      false,
    );
    for (let i = 0; i < 30; i++) await Promise.resolve();
  }
  it('accepts runtime subscription with no token, forces live and keeps subscription limits', async () => {
    await subscribe('runtime');
    expect(publications.assertPublished).toHaveBeenCalledWith(projectId);
    expect(hub.subscribe).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        consumer: 'runtime',
        mode: 'live',
        projectId,
        tagIds: [tagId],
      }),
    );
    expect(socket.send).toHaveBeenCalledWith(JSON.stringify({ type: 'ready' }));
    jest.advanceTimersByTime(5001);
    expect(socket.close).not.toHaveBeenCalled();
  });
  it('rejects unpublished runtime and leaves Designer subscriptions protected', async () => {
    publications.assertPublished.mockRejectedValue(new Error('unpublished'));
    await subscribe('runtime');
    expect(hub.subscribe).not.toHaveBeenCalled();
    expect(socket.send).toHaveBeenCalledWith(
      expect.stringContaining('FORBIDDEN'),
    );
    await subscribe('designer');
    expect(socket.close).toHaveBeenCalledWith(4401, 'Authentication required');
  });
});
