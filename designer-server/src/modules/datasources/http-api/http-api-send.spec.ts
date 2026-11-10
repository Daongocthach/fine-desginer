import { BadRequestException } from '@nestjs/common';
import { HttpApiClient } from './http-api.client';

describe('HttpApiClient.send', () => {
  const client = new HttpApiClient();
  const config = {
    url: 'https://factory.local/api/items/{{id}}',
    method: 'GET',
  };
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns the raw answer and parsed json on 2xx', async () => {
    fetchMock.mockResolvedValue(
      new Response('{"id":42}', {
        status: 200,
        statusText: 'OK',
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const result = await client.send(config, { id: 42 });
    expect(result).toMatchObject({
      success: true,
      status: 200,
      statusText: 'OK',
      headers: { 'content-type': 'application/json' },
      body: '{"id":42}',
      json: { id: 42 },
      truncated: false,
    });
    expect(result.success && result.durationMs).toBeGreaterThanOrEqual(0);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://factory.local/api/items/42',
      expect.objectContaining({ method: 'GET', redirect: 'follow' }),
    );
  });

  it('returns success with the status and body on 404 and 500', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('{"error":"not found"}', { status: 404 }),
    );
    expect(await client.send(config, { id: 1 })).toMatchObject({
      success: true,
      status: 404,
      body: '{"error":"not found"}',
      json: { error: 'not found' },
    });
    fetchMock.mockResolvedValueOnce(new Response('boom', { status: 500 }));
    expect(await client.send(config, { id: 1 })).toMatchObject({
      success: true,
      status: 500,
      body: 'boom',
    });
  });

  it('returns the text without json when the body is not JSON', async () => {
    fetchMock.mockResolvedValue(
      new Response('<html>ok</html>', { status: 200 }),
    );
    const result = await client.send(config, { id: 1 });
    expect(result.success && 'json' in result).toBe(false);
    expect(result).toMatchObject({ success: true, body: '<html>ok</html>' });
  });

  it('returns an empty body without json', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    const result = await client.send(config, { id: 1 });
    expect(result).toMatchObject({ success: true, status: 204, body: '' });
    expect(result.success && 'json' in result).toBe(false);
  });

  it('keeps a JSON null body as json null', async () => {
    fetchMock.mockResolvedValue(new Response('null', { status: 200 }));
    const result = await client.send(config, { id: 1 });
    expect(result).toMatchObject({ success: true, json: null });
  });

  it('refuses a body larger than 2MB', async () => {
    const cancel = jest.fn();
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(1024 * 1024));
        controller.enqueue(new Uint8Array(1024 * 1024 + 1));
      },
      cancel,
    });
    fetchMock.mockResolvedValue(new Response(body, { status: 200 }));
    const result = await client.send(config, { id: 1 });
    expect(result).toMatchObject({
      success: false,
      message: 'response too large',
    });
    expect(cancel).toHaveBeenCalled();
  });

  it('reports a timeout with the safe message and a ten-second signal', async () => {
    const timeout = jest.spyOn(AbortSignal, 'timeout');
    fetchMock.mockRejectedValue(
      new DOMException('private timeout detail', 'TimeoutError'),
    );
    const result = await client.send(config, { id: 1 });
    expect(timeout).toHaveBeenCalledWith(10000);
    expect(result).toMatchObject({
      success: false,
      message: 'request timeout',
    });
    expect(JSON.stringify(result)).not.toContain('private');
  });

  it('hides network errors behind a generic message', async () => {
    fetchMock.mockRejectedValue(new Error('ECONNREFUSED 10.0.0.5:5000'));
    const result = await client.send(config, { id: 1 });
    expect(result).toMatchObject({
      success: false,
      message: 'HTTP request failed',
    });
    expect(JSON.stringify(result)).not.toContain('10.0.0.5');
  });

  it('reports a redirect that ends on a non-http URL', async () => {
    const response = new Response('{}');
    Object.defineProperty(response, 'url', { value: 'file:///etc/passwd' });
    fetchMock.mockResolvedValue(response);
    expect(await client.send(config, { id: 1 })).toMatchObject({
      success: false,
      message: 'Invalid URL',
    });
  });

  it('sends PUT and DELETE with their body after applying vars', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));
    await client.send(
      {
        url: 'https://factory.local/api/items/{{id}}',
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: '{"qty": {{qty}}}',
      },
      { id: 'a b', qty: 10 },
    );
    expect(fetchMock).toHaveBeenLastCalledWith(
      'https://factory.local/api/items/a%20b',
      expect.objectContaining({
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: '{"qty": 10}',
      }),
    );
    await client.send(
      {
        url: 'https://factory.local/api/items/1',
        method: 'DELETE',
        body: null,
      },
      {},
    );
    expect(fetchMock).toHaveBeenLastCalledWith(
      'https://factory.local/api/items/1',
      expect.objectContaining({ method: 'DELETE', body: null }),
    );
  });

  it('refuses a missing variable without sending a request', async () => {
    await expect(client.send(config, {})).rejects.toThrow(
      new BadRequestException('missing variable "id"'),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses an invalid configuration without sending a request', async () => {
    await expect(
      client.send({ url: 'ftp://factory.local/a', method: 'GET' }),
    ).rejects.toThrow('Invalid URL');
    await expect(
      client.send({ url: 'https://factory.local/a', method: 'PATCH' }),
    ).rejects.toThrow('Invalid method');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('withJsonContentType', () => {
  const { withJsonContentType } =
    jest.requireActual<typeof import('./http-api.client')>('./http-api.client');
  it('adds application/json for a JSON body without Content-Type', () => {
    expect(
      withJsonContentType({ headers: {}, body: '{"a":1}' }).headers,
    ).toEqual({ 'Content-Type': 'application/json' });
  });
  it('keeps an explicit Content-Type and non-JSON bodies', () => {
    expect(
      withJsonContentType({
        headers: { 'content-type': 'text/plain' },
        body: '{}',
      }).headers,
    ).toEqual({ 'content-type': 'text/plain' });
    expect(withJsonContentType({ headers: {}, body: 'a=1' }).headers).toEqual(
      {},
    );
    expect(withJsonContentType({ headers: {}, body: null }).headers).toEqual(
      {},
    );
  });
});
