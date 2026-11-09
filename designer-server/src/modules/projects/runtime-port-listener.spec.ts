import type { INestApplication } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { EventEmitter } from 'node:events';
import * as http from 'node:http';
import { startRuntimePortListeners } from './runtime-port-listener';

describe('startRuntimePortListeners', () => {
  let app: Partial<INestApplication>;
  let config: { get: jest.Mock };
  let mainHttpServer: EventEmitter & { emit: jest.Mock };
  let expressApp: jest.Mock;

  beforeEach(() => {
    mainHttpServer = new EventEmitter() as EventEmitter & { emit: jest.Mock };
    mainHttpServer.emit = jest.fn();
    expressApp = jest.fn();

    app = {
      getHttpServer: jest.fn().mockReturnValue(mainHttpServer),
      getHttpAdapter: jest.fn().mockReturnValue({
        getInstance: () => expressApp,
      }),
    };

    config = {
      get: jest.fn((key: string, fallback?: unknown) => {
        if (key === 'RUNTIME_PORT_LISTEN') return true;
        if (key === 'RUNTIME_PORT_FIRST') return 9001;
        if (key === 'RUNTIME_PORT_LAST') return 9002;
        return fallback;
      }),
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns null if RUNTIME_PORT_LISTEN is false', () => {
    config.get.mockImplementation((key: string) => {
      if (key === 'RUNTIME_PORT_LISTEN') return false;
      return undefined;
    });

    const result = startRuntimePortListeners(
      app as INestApplication,
      config as unknown as ConfigService,
    );
    expect(result).toBeNull();
  });

  it('returns null if port range is not set', () => {
    config.get.mockImplementation((key: string) => {
      if (key === 'RUNTIME_PORT_LISTEN') return true;
      return undefined;
    });

    const result = startRuntimePortListeners(
      app as INestApplication,
      config as unknown as ConfigService,
    );
    expect(result).toBeNull();
  });

  it('creates listeners for each port in range and proxies requests and upgrades', async () => {
    const listenSpies: jest.Mock[] = [];
    const createdServers: http.Server[] = [];

    jest.spyOn(http, 'createServer').mockImplementation(((handler: (req: http.IncomingMessage, res: http.ServerResponse) => void) => {
      const server = new EventEmitter() as unknown as http.Server;
      const listenMock = jest.fn((port: number, cb?: () => void) => {
        if (cb) cb();
        return server;
      });
      listenSpies.push(listenMock);
      server.listen = listenMock as unknown as typeof server.listen;
      server.close = jest.fn((cb?: (err?: Error) => void) => {
        if (cb) cb();
        return server;
      }) as unknown as typeof server.close;

      (server as unknown as { handler: typeof handler }).handler = handler;
      createdServers.push(server);
      return server;
    }) as unknown as typeof http.createServer);

    const manager = startRuntimePortListeners(
      app as INestApplication,
      config as unknown as ConfigService,
    );

    expect(manager).not.toBeNull();
    expect(manager?.servers.length).toBe(2);
    expect(listenSpies[0]).toHaveBeenCalledWith(9001, expect.any(Function));
    expect(listenSpies[1]).toHaveBeenCalledWith(9002, expect.any(Function));

    // Test HTTP request handler attaches port header
    const mockReq = { headers: {} } as http.IncomingMessage;
    const mockRes = {} as http.ServerResponse;
    const handler = (createdServers[0] as unknown as { handler: (req: unknown, res: unknown) => void }).handler;
    handler(mockReq, mockRes);

    expect(mockReq.headers['x-fine-runtime-port']).toBe('9001');
    expect(expressApp).toHaveBeenCalledWith(mockReq, mockRes);

    // Test WebSocket upgrade event attaches port header and forwards to mainHttpServer
    const mockSocket = {};
    const mockHead = Buffer.from([]);
    createdServers[0].emit('upgrade', mockReq, mockSocket, mockHead);

    expect(mockReq.headers['x-fine-runtime-port']).toBe('9001');
    expect(mainHttpServer.emit).toHaveBeenCalledWith('upgrade', mockReq, mockSocket, mockHead);

    // Test close
    await manager?.close();
    for (const server of createdServers) {
      expect(server.close).toHaveBeenCalled();
    }
  });
});
