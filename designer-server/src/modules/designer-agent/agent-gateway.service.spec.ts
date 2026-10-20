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
    expect(JSON.parse(options.body)).not.toHaveProperty('reasoning_effort');
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(false);
    expect(options.signal.aborted).toBe(false);
    controller.abort();
    expect(fetchMock.mock.calls[0][1].signal.aborted).toBe(true);
    expect(options.signal.aborted).toBe(true);
  });
  it('forwards AI_REASONING_EFFORT as reasoning_effort', async () => {
    service = new AgentGatewayService(
      new ConfigService({
        AI_BASE_URL: 'http://localhost:20128/v1',
        AI_API_KEY: 'test-only-key',
        AI_MODEL: 'test-model',
        AI_REASONING_EFFORT: 'low',
      }),
    );
    fetchMock.mockResolvedValueOnce(models()).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{}' }, finish_reason: 'stop' }],
        }),
      ),
    );
    await service.complete(undefined, [{ role: 'user', content: 'Hi' }], false);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({
      reasoning_effort: 'low',
    });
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
  it('reuses the model list across completions and refreshes it for an unknown model', async () => {
    const completion = () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{}' }, finish_reason: 'stop' }],
        }),
      );
    fetchMock
      .mockResolvedValueOnce(models())
      .mockResolvedValueOnce(completion())
      .mockResolvedValueOnce(completion());
    await service.complete(undefined, [], false);
    await service.complete('test-model', [], false);
    const urls = fetchMock.mock.calls.map(([url]) => url as string);
    expect(urls.filter((url) => url.endsWith('/models'))).toHaveLength(1);

    fetchMock.mockResolvedValueOnce(models());
    await expect(service.complete('new-model', [], false)).rejects.toThrow(
      BadRequestException,
    );
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe(
      'http://localhost:20128/v1/models',
    );
  });
  it('infers vision for known model families when the gateway does not report it', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            { id: 'kr/claude-opus-5.5', capabilities: { thinking: false } },
            { id: 'kr/gpt-5.6-luna' },
            { id: 'kr/auto' },
            { id: 'kr/deepseek-3.2' },
            // A capability reported by the gateway is kept as is.
            { id: 'kr/claude-haiku-4.5', capabilities: { vision: false } },
          ],
        }),
      ),
    );
    expect(await service.models()).toEqual([
      { id: 'kr/claude-opus-5.5', vision: true },
      { id: 'kr/gpt-5.6-luna', vision: true },
      { id: 'kr/auto', vision: false },
      { id: 'kr/deepseek-3.2', vision: false },
      { id: 'kr/claude-haiku-4.5', vision: false },
    ]);
  });
  it('uses AI_VISION_MODELS patterns instead of the built-in list', async () => {
    const configured = new AgentGatewayService(
      new ConfigService({
        AI_BASE_URL: 'http://localhost:20128/v1',
        AI_API_KEY: 'test-only-key',
        AI_VISION_MODELS: ['kr/auto', '*qwen*'],
      }),
    );
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            { id: 'kr/auto' },
            { id: 'kr/qwen3-coder-next' },
            { id: 'kr/claude-opus-5.5' },
          ],
        }),
      ),
    );
    expect(
      (await configured.models()).map((model) => [model.id, model.vision]),
    ).toEqual([
      ['kr/auto', true],
      ['kr/qwen3-coder-next', true],
      ['kr/claude-opus-5.5', false],
    ]);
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
