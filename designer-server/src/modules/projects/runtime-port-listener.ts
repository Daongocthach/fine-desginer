import { Logger } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import * as http from 'node:http';

export interface RuntimePortListenerManager {
  servers: http.Server[];
  close: () => Promise<void>;
}

export function startRuntimePortListeners(
  app: INestApplication,
  config: ConfigService,
): RuntimePortListenerManager | null {
  const listenEnabled = config.get<boolean>('RUNTIME_PORT_LISTEN', false);
  if (!listenEnabled) return null;

  const first = config.get<number | undefined>('RUNTIME_PORT_FIRST');
  const last = config.get<number | undefined>('RUNTIME_PORT_LAST');
  if (first === undefined || last === undefined) return null;

  const logger = new Logger('RuntimePortListeners');
  const mainHttpServer = app.getHttpServer() as http.Server;
  const expressApp = app.getHttpAdapter().getInstance() as (
    req: Request,
    res: Response,
  ) => void;

  const servers: http.Server[] = [];

  for (let port = first; port <= last; port++) {
    const server = http.createServer((req, res) => {
      req.headers['x-fine-runtime-port'] = String(port);
      expressApp(req as Request, res as Response);
    });

    server.on('upgrade', (req, socket, head) => {
      req.headers['x-fine-runtime-port'] = String(port);
      mainHttpServer.emit('upgrade', req, socket, head);
    });

    server.on('error', (err) => {
      logger.error(`Runtime port ${port} server error: ${err.message}`);
    });

    server.listen(port, () => {
      logger.log(`Runtime port listener active on port ${port}`);
    });

    servers.push(server);
  }

  const close = async () => {
    await Promise.all(
      servers.map(
        (server) =>
          new Promise<void>((resolve) => {
            server.close(() => resolve());
          }),
      ),
    );
  };

  return { servers, close };
}
