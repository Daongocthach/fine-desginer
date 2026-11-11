import { ValidationPipe } from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { PROJECT_ACCESS_KEY } from '../../../common/decorators/project-access.decorator';
import { HttpApiPreviewDto } from '../dto/http-api-preview.dto';
import { DatasourcesController } from '../datasources.controller';
import { DatasourcesService } from '../datasources.service';
import { DatasourceDiagnosticsService } from '../datasource-diagnostics.service';
import { HttpApiClient } from './http-api.client';
import type { HttpApiAuthService } from './http-api-auth.service';

jest.mock('../opc-ua-client.service', () => ({ OpcUaClientService: class {} }));

describe('POST HTTP API preview', () => {
  const controller = new DatasourcesController(
    {} as DatasourcesService,
    {} as DatasourceDiagnosticsService,
    new HttpApiClient(),
    {} as HttpApiAuthService,
  );
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });
  let fetchMock: jest.SpyInstance;
  const preview = async (body: unknown) =>
    controller.preview(
      '10000000-0000-4000-8000-000000000001',
      (await pipe.transform(body, {
        type: 'body',
        metatype: HttpApiPreviewDto,
      })) as HttpApiPreviewDto,
    );
  const payload = { url: 'https://factory.local/api', rowsPath: 'data' };
  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });
  afterEach(() => jest.restoreAllMocks());
  it('uses the same project EDIT permission as datasource creation and returns HTTP 200', () => {
    expect(Reflect.getMetadata(PROJECT_ACCESS_KEY, controller.preview)).toEqual(
      Reflect.getMetadata(PROJECT_ACCESS_KEY, controller.create),
    );
    expect(Reflect.getMetadata(HTTP_CODE_METADATA, controller.preview)).toBe(
      200,
    );
  });
  it('returns a table at 200 and sends POST headers/body server-side', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ data: [{ id: 2, active: true }] })),
    );
    const response = await preview({
      ...payload,
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'raw',
    });
    expect(response).toMatchObject({
      success: true,
      columns: [
        { key: 'id', type: 'number' },
        { key: 'active', type: 'boolean' },
      ],
      rows: [{ id: 2, active: true }],
      truncated: false,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      payload.url,
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: 'raw',
        redirect: 'follow',
        signal: expect.any(AbortSignal),
      }),
    );
  });
  it.each([
    [() => new Response('private details', { status: 503 }), 'HTTP 503'],
    [() => new Response('<html>private</html>'), 'invalid JSON'],
    [() => new Response('{}'), 'rowsPath not found'],
    [() => new Response('x'.repeat(2 * 1024 * 1024 + 1)), 'response too large'],
  ])('returns safe request failures at 200', async (response, message) => {
    fetchMock.mockResolvedValue(response());
    const result = await preview(payload);
    expect(result).toMatchObject({ success: false, message });
    expect(JSON.stringify(result)).not.toContain('private');
  });
  it('uses a ten-second timeout and reports timeout without internal details', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    fetchMock.mockRejectedValue(
      new DOMException('private timeout detail', 'TimeoutError'),
    );
    const result = await preview(payload);
    expect(timeout).toHaveBeenCalledWith(10000);
    expect(result.message).toBe('request timeout');
  });
  it('cancels the stream when cumulative bytes exceed 2MB', async () => {
    const cancel = jest.fn();
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(1024 * 1024));
        controller.enqueue(new Uint8Array(1024 * 1024 + 1));
      },
      cancel,
    });
    fetchMock.mockResolvedValue(new Response(body));
    await preview(payload);
    expect(cancel).toHaveBeenCalled();
  });
  it('checks the final redirect URL and hides transport errors', async () => {
    const response = new Response('{}');
    Object.defineProperty(response, 'url', { value: 'file:///private/data' });
    fetchMock
      .mockResolvedValueOnce(response)
      .mockRejectedValueOnce(new Error('private network details'));
    expect((await preview(payload)).message).toBe('Invalid URL');
    expect((await preview(payload)).message).toBe('HTTP request failed');
  });
  it.each([
    { url: 'ftp://host/a' },
    { headers: { 'bad name': 'value' } },
    { method: 'PUT' },
    { url: 1 },
    { extra: true },
  ])('returns 400 for invalid configuration %p', async (invalid) => {
    await expect(preview({ ...payload, ...invalid })).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
