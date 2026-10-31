import { NestApplicationOptions } from '@nestjs/common';

/**
 * Options of the Nest application (see main.ts).
 *
 * forceCloseConnections: on shutdown, open connections are closed after the
 * destroy hooks. Without it the HTTP server waits for every client, and an
 * open SSE stream (project presence) keeps the process alive until it is
 * killed, so Prisma never disconnects.
 */
export const APP_OPTIONS: NestApplicationOptions = {
  bodyParser: false,
  forceCloseConnections: true,
};
