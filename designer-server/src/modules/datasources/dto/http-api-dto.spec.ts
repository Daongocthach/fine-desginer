import { ValidationPipe } from '@nestjs/common';
import { CallHttpApiDto } from './call-http-api.dto';
import { FetchHttpApiDto } from './fetch-http-api.dto';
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
        vars: Object.fromEntries(
          Array.from({ length: 51 }, (_, i) => [`v${i}`, i]),
        ),
      }),
    ).rejects.toThrow();
  });

  it('keeps vars optional on a call', async () => {
    await expect(
      check(CallHttpApiDto, { name: 'get_product' }),
    ).resolves.toMatchObject({ name: 'get_product' });
  });
});

describe('HTTP API send body DTO', () => {
  const base = { url: 'https://x/a', method: 'POST' };
  it('accepts a form body with bodyType and rows', async () => {
    await expect(
      check(SendHttpApiDto, {
        ...base,
        bodyType: 'urlencoded',
        formFields: [{ key: 'a', value: '{{b}}', enabled: true }],
      }),
    ).resolves.toMatchObject({ bodyType: 'urlencoded' });
  });
  it('refuses an unknown bodyType', async () => {
    await expect(
      check(SendHttpApiDto, { ...base, bodyType: 'binary' }),
    ).rejects.toThrow();
  });
  it('refuses malformed or oversized formFields', async () => {
    await expect(
      check(SendHttpApiDto, {
        ...base,
        formFields: [{ key: 'a', value: 1, enabled: true }],
      }),
    ).rejects.toThrow();
    await expect(
      check(SendHttpApiDto, {
        ...base,
        formFields: [{ key: 'a', value: 'b', enabled: true, extra: 1 }],
      }),
    ).rejects.toThrow();
    await expect(
      check(SendHttpApiDto, {
        ...base,
        formFields: Array.from({ length: 101 }, () => ({
          key: 'a',
          value: 'b',
          enabled: true,
        })),
      }),
    ).rejects.toThrow();
  });
});

describe('FetchHttpApiDto', () => {
  it('normalizes method case and accepts PATCH/HEAD', async () => {
    await expect(
      check(FetchHttpApiDto, { url: 'https://x/a', method: 'patch' }),
    ).resolves.toMatchObject({ url: 'https://x/a', method: 'PATCH' });
    await expect(
      check(FetchHttpApiDto, { url: 'https://x/a', method: 'head' }),
    ).resolves.toMatchObject({ url: 'https://x/a', method: 'HEAD' });
  });

  it('rejects invalid methods and unknown fields', async () => {
    await expect(
      check(FetchHttpApiDto, { url: 'https://x/a', method: 'TRACE' }),
    ).rejects.toThrow();
    await expect(
      check(FetchHttpApiDto, { url: 'https://x/a', extra: 1 }),
    ).rejects.toThrow();
  });
});
