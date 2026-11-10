import { HttpApiClient } from './http-api.client';

describe('HttpApiClient.fetchJson', () => {
  const client = new HttpApiClient();
  let fetchMock: jest.SpyInstance;
  const config = { url: 'https://factory.local/api', method: 'GET' };

  beforeEach(() => {
    fetchMock = jest.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns { success: true, json } on 200 OK with valid JSON', async () => {
    const data = { products: [{ id: 1, name: 'A' }] };
    fetchMock.mockResolvedValue(new Response(JSON.stringify(data)));

    const result = await client.fetchJson(config);
    expect(result).toEqual({ success: true, json: data });
  });

  it('returns { success: false, message: "HTTP <status>" } when HTTP is not 2xx', async () => {
    fetchMock.mockResolvedValue(new Response('Error', { status: 500 }));

    const result = await client.fetchJson(config);
    expect(result).toEqual({ success: false, message: 'HTTP 500' });
  });

  it('returns { success: false, message: "invalid JSON" } when response body is not valid JSON', async () => {
    fetchMock.mockResolvedValue(new Response('<html>not json</html>', { status: 200 }));

    const result = await client.fetchJson(config);
    expect(result).toEqual({ success: false, message: 'invalid JSON' });
  });

  it('returns { success: false, message: "response too large" } when body exceeds 2MB', async () => {
    const cancel = jest.fn();
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(1024 * 1024));
        controller.enqueue(new Uint8Array(1024 * 1024 + 1));
      },
      cancel,
    });
    fetchMock.mockResolvedValue(new Response(body));

    const result = await client.fetchJson(config);
    expect(result).toEqual({ success: false, message: 'response too large' });
    expect(cancel).toHaveBeenCalled();
  });

  it('returns { success: false, message: "request timeout" } on timeout error', async () => {
    fetchMock.mockRejectedValue(
      new DOMException('Request timed out', 'TimeoutError'),
    );

    const result = await client.fetchJson(config);
    expect(result).toEqual({ success: false, message: 'request timeout' });
  });

  it('returns { success: false, message: "Invalid URL" } when redirect target is not http/https', async () => {
    const response = new Response('{}');
    Object.defineProperty(response, 'url', { value: 'file:///etc/passwd' });
    fetchMock.mockResolvedValue(response);

    const result = await client.fetchJson(config);
    expect(result).toEqual({ success: false, message: 'Invalid URL' });
  });
});
