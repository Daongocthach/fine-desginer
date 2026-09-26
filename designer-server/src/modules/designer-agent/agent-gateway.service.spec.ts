import { ConfigService } from '@nestjs/config';
import {
  BadGatewayException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AgentGatewayService } from './agent-gateway.service';

describe('9Router gateway', () => {
  const originalFetch = global.fetch;
  let fetchMock: jest.Mock;
  let service: AgentGatewayService;
  beforeEach(() => {
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    service = new AgentGatewayService(
      new ConfigService({
        AI_BASE_URL: 'http://localhost:20128/v1',
        AI_API_KEY: 'test-only-key',
        AI_MODEL: 'test-model',
        AI_TIMEOUT_MS: 5000,
      }),
    );
  });
  afterAll(() => {
    global.fetch = originalFetch;
  });
  const models = () =>
    new Response(
      JSON.stringify({
        data: [{ id: 'test-model', capabilities: { vision: false } }],
      }),
    );
  it('uses server credentials and forwards the selected model', async () => {
    fetchMock.mockResolvedValueOnce(models()).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{}' }, finish_reason: 'stop' }],
        }),
      ),
    );
    const controller = new AbortController();
    expect(
      await service.complete(
        undefined,
        [{ role: 'user', content: 'Hello' }],
        false,
        { maxTokens: 123, signal: controller.signal },
      ),
    ).toEqual({ model: 'test-model', content: '{}' });
    const [url, options] = fetchMock.mock.calls[1];
    expect(url).toBe('http://localhost:20128/v1/chat/completions');
    expect(options.headers.Authorization).toBe('Bearer test-only-key');
    expect(JSON.parse(options.body)).toMatchObject({
      model: 'test-model',
      max_tokens: 123,
    });
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false);
    expect(options.signal.aborted).toBe(false);
    controller.abort();
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
    expect(options.signal.aborted).toBe(true);
  });
  it('rejects unknown models and images sent to a nonvision model', async () => {
    fetchMock.mockResolvedValueOnce(models());
    await expect(service.complete('unknown', [], false)).rejects.toThrow(
      BadRequestException,
    );
    fetchMock.mockResolvedValueOnce(models());
    await expect(service.complete('test-model', [], true)).rejects.toThrow(
      BadRequestException,
    );
  });
  it('does not expose upstream secrets on auth failure', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('secret-provider-token', { status: 401 }),
    );
    await expect(service.models()).rejects.toThrow('Kiểm tra AI_API_KEY');
  });
  it('reports unavailable gateway without throwing from settings', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    expect(await service.status()).toMatchObject({
      connected: false,
      models: [],
    });
    fetchMock.mockRejectedValueOnce(new Error('timeout'));
    await expect(service.models()).rejects.toThrow(ServiceUnavailableException);
  });
  it('rejects truncated model output', async () => {
    fetchMock.mockResolvedValueOnce(models()).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{' }, finish_reason: 'length' }],
        }),
      ),
    );
    await expect(service.complete(undefined, [], false)).rejects.toThrow(
      BadGatewayException,
    );
  });
});
