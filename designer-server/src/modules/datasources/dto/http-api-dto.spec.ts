import { ValidationPipe } from '@nestjs/common';
import { CallHttpApiDto } from './call-http-api.dto';
import { SendHttpApiDto } from './send-http-api.dto';

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});
const check = (metatype: new () => object, body: unknown) =>
  pipe.transform(body, { type: 'body', metatype });

describe('HTTP API request DTOs', () => {
  it('accepts GET, POST, PUT and DELETE for a send', async () => {
    for (const method of ['GET', 'POST', 'PUT', 'DELETE'])
      await expect(
        check(SendHttpApiDto, { url: 'https://x/a', method }),
      ).resolves.toMatchObject({ method });
  });

  it('refuses other methods and unknown fields on a send', async () => {
    await expect(
      check(SendHttpApiDto, { url: 'https://x/a', method: 'PATCH' }),
    ).rejects.toThrow();
    await expect(
      check(SendHttpApiDto, { url: 'https://x/a', method: 'GET', extra: 1 }),
    ).rejects.toThrow();
  });

  it('accepts scalar vars and rejects nested or oversized ones', async () => {
    await expect(
      check(CallHttpApiDto, {
        name: 'get_product',
        vars: { id: 42, flag: true, text: null },
      }),
    ).resolves.toMatchObject({ vars: { id: 42, flag: true, text: null } });
    await expect(
      check(CallHttpApiDto, { name: 'get_product', vars: { id: { a: 1 } } }),
    ).rejects.toThrow();
    await expect(
      check(CallHttpApiDto, {
        name: 'get_product',
        vars: { id: 'x'.repeat(2001) },
      }),
    ).rejects.toThrow();
    await expect(
      check(CallHttpApiDto, {
        name: 'get_product',
        vars: Object.fromEntries(Array.from({ length: 51 }, (_, i) => [`v${i}`, i])),
      }),
    ).rejects.toThrow();
  });

  it('keeps vars optional on a call', async () => {
    await expect(
      check(CallHttpApiDto, { name: 'get_product' }),
    ).resolves.toMatchObject({ name: 'get_product' });
  });
});
