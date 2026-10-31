import { Controller, MessageEvent, Sse } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { get, IncomingMessage } from 'node:http';
import { AddressInfo } from 'node:net';
import { NEVER, Observable } from 'rxjs';
import { APP_OPTIONS } from './app.options';

@Controller()
class StreamController {
  @Sse('stream')
  stream(): Observable<MessageEvent> {
    return NEVER;
  }
}

describe('APP_OPTIONS', () => {
  it('lets the app shut down while a client keeps an SSE stream open', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [StreamController],
    }).compile();
    const app =
      moduleRef.createNestApplication<NestExpressApplication>(APP_OPTIONS);
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address() as AddressInfo;

    const response = await new Promise<IncomingMessage>((resolve, reject) => {
      get({ host: '127.0.0.1', port, path: '/stream' }, resolve).on(
        'error',
        reject,
      );
    });
    expect(response.headers['content-type']).toContain('text/event-stream');
    const streamClosed = new Promise<void>((resolve) =>
      response.on('close', resolve),
    );
    response.resume();

    // Without forceCloseConnections this waits for the stream forever.
    await app.close();
    await streamClosed;
  }, 10_000);
});
