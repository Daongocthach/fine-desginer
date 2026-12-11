import { ConfigService } from '@nestjs/config';
import {
  BadGatewayException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  AgentGatewayService,
  parseRouterQuotas,
} from './agent-gateway.service';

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
  it('explains an empty malformed_function_call reply and passes content through', async () => {
    const reply = (content: string) =>
      new Response(
        JSON.stringify({
          choices: [
            { message: { content }, finish_reason: 'malformed_function_call' },
          ],
        }),
      );
    // An empty reply is asked once more.
    fetchMock
      .mockResolvedValueOnce(models())
      .mockResolvedValueOnce(reply(''))
      .mockResolvedValueOnce(reply('{"ok":true}'));
    await expect(service.complete(undefined, [], false)).resolves.toEqual({
      model: 'test-model',
      content: '{"ok":true}',
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    // Two empty replies in a row explain what went wrong.
    fetchMock.mockResolvedValueOnce(reply('')).mockResolvedValueOnce(reply(''));
    await expect(service.complete(undefined, [], false)).rejects.toThrow(
      new BadGatewayException(
        'Model test-model tạo JSON hỏng (malformed_function_call). Hãy thử lại, chia nhỏ yêu cầu hoặc chọn model khác (ví dụ Claude).',
      ),
    );
    // Content that came back anyway is left to the bracket repair.
    fetchMock.mockResolvedValueOnce(reply('{"a":1]}'));
    await expect(service.complete(undefined, [], false)).resolves.toEqual({
      model: 'test-model',
      content: '{"a":1]}',
    });
  });

  it('turns native tool calls into the agent JSON protocol', async () => {
    // As Gemini through 9Router answers now and then: tool_calls, no content.
    fetchMock.mockResolvedValueOnce(models()).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: null,
                tool_calls: [
                  {
                    id: 'call_1',
                    type: 'function',
                    function: { name: 'get_widget_catalog', arguments: '{}' },
                  },
                ],
              },
              finish_reason: 'tool_calls',
            },
          ],
        }),
      ),
    );
    const { content } = await service.complete(undefined, [], false);
    expect(JSON.parse(content)).toEqual({
      action: 'tools',
      calls: [{ name: 'get_widget_catalog', arguments: '{}' }],
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('asks an empty reply again and names its finish reason', async () => {
    const empty = () =>
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '' }, finish_reason: 'stop' }],
        }),
      );
    fetchMock
      .mockResolvedValueOnce(models())
      .mockResolvedValueOnce(empty())
      .mockResolvedValueOnce(empty());
    await expect(service.complete(undefined, [], false)).rejects.toThrow(
      new BadGatewayException('Model không trả nội dung (stop).'),
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('reports a reply cut by max_tokens instead of repairing it', async () => {
    fetchMock.mockResolvedValueOnce(models()).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: { content: '{"html":"<div' },
              finish_reason: 'max_tokens',
            },
          ],
        }),
      ),
    );
    await expect(service.complete(undefined, [], false)).rejects.toThrow(
      'Kết quả bị cắt do giới hạn token',
    );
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
  it('falls back to the first model when AI_MODEL is gone and lists models for a wrong choice', async () => {
    const offered = () =>
      new Response(
        JSON.stringify({ data: [{ id: 'other-a' }, { id: 'other-b' }] }),
      );
    fetchMock.mockResolvedValueOnce(offered()).mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{}' }, finish_reason: 'stop' }],
        }),
      ),
    );
    expect(await service.complete(undefined, [], false)).toEqual({
      model: 'other-a',
      content: '{}',
    });
    fetchMock.mockResolvedValueOnce(offered());
    await expect(service.complete('test-model', [], false)).rejects.toThrow(
      'Model khả dụng: other-a, other-b',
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
  it('offers only AI_MODELS, in their configured order', async () => {
    const configured = new AgentGatewayService(
      new ConfigService({
        AI_BASE_URL: 'http://localhost:20128/v1',
        AI_API_KEY: 'test-only-key',
        AI_MODELS: ['kr/claude-opus-5.5', 'kr/claude-haiku-*'],
      }),
    );
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: [
            { id: 'kr/claude-haiku-5.5' },
            { id: 'kr/claude-opus-5.5-thinking' },
            { id: 'kr/claude-opus-5.5' },
            { id: 'kr/auto' },
          ],
        }),
      ),
    );
    expect((await configured.models()).map((model) => model.id)).toEqual([
      'kr/claude-opus-5.5',
      'kr/claude-haiku-5.5',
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

  describe('remaining quota', () => {
    const withPassword = () =>
      new AgentGatewayService(
        new ConfigService({
          AI_BASE_URL: 'http://localhost:20128/v1',
          AI_ROUTER_PASSWORD: 'test-only-password',
        }),
      );
    const login = (token = 'session-1') =>
      new Response('{"success":true}', {
        headers: { 'Set-Cookie': `auth_token=${token}; Path=/; HttpOnly` },
      });
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status });

    it('stays hidden without a dashboard password', async () => {
      await expect(service.usage()).resolves.toMatchObject({
        configured: false,
        accounts: [],
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('logs in once and reads the quota of active Antigravity accounts', async () => {
      const gateway = withPassword();
      fetchMock
        .mockResolvedValueOnce(login())
        .mockResolvedValueOnce(
          json({
            connections: [
              {
                id: 'a1',
                provider: 'antigravity',
                name: 'Main',
                isActive: true,
              },
              { id: 'a2', provider: 'antigravity', isActive: false },
              { id: 'c1', provider: 'codex', name: 'Other' },
            ],
          }),
        )
        .mockResolvedValueOnce(
          json({
            plan: 'Pro',
            quotas: {
              gemini_session: {
                remainingPercentage: 81.6,
                resetAt: '2026-10-20T12:00:00.000Z',
                displayName: 'Gemini (5h)',
              },
              gemini_weekly: { remainingPercentage: 140 },
            },
            subscriptionInfo: { email: 'kept-private@example.com' },
          }),
        );
      const usage = await gateway.usage();
      expect(usage).toMatchObject({
        configured: true,
        accounts: [
          {
            provider: 'antigravity',
            name: 'Main',
            plan: 'Pro',
            quotas: [
              {
                key: 'gemini_session',
                label: 'Gemini (5h)',
                remainingPercent: 82,
                resetAt: '2026-10-20T12:00:00.000Z',
              },
              { key: 'gemini_weekly', remainingPercent: 100, resetAt: null },
            ],
          },
        ],
      });
      expect(JSON.stringify(usage)).not.toContain('kept-private');
      const [loginUrl, loginOptions] = fetchMock.mock.calls[0];
      expect(loginUrl).toBe('http://localhost:20128/api/auth/login');
      expect(JSON.parse(loginOptions.body)).toEqual({
        password: 'test-only-password',
      });
      expect(fetchMock.mock.calls[2][0]).toBe(
        'http://localhost:20128/api/usage/a1',
      );
      expect(fetchMock.mock.calls[2][1].headers.Cookie).toBe(
        'auth_token=session-1',
      );
      // Cached: no second round trip.
      await gateway.usage();
      expect(fetchMock).toHaveBeenCalledTimes(3);
    });

    it('logs in again when the session expired and reports a wrong password', async () => {
      const gateway = withPassword();
      fetchMock
        .mockResolvedValueOnce(login('old'))
        .mockResolvedValueOnce(json({ error: 'Unauthorized' }, 401))
        .mockResolvedValueOnce(login('new'))
        .mockResolvedValueOnce(json({ connections: [] }));
      await expect(gateway.usage()).resolves.toMatchObject({ accounts: [] });
      expect(fetchMock.mock.calls[3][1].headers.Cookie).toBe('auth_token=new');

      const wrong = withPassword();
      fetchMock.mockResolvedValueOnce(json({ error: 'Invalid' }, 401));
      await expect(wrong.usage()).resolves.toMatchObject({
        configured: true,
        message: 'Sai mật khẩu dashboard 9Router (AI_ROUTER_PASSWORD).',
      });
    });

    it('ignores entries without a remaining percentage', () => {
      expect(parseRouterQuotas({ message: 'x', quotas: { a: {} } })).toEqual(
        [],
      );
      expect(
        parseRouterQuotas({ g: { remainingPercentage: 0, displayName: 'G' } }),
      ).toEqual([{ key: 'g', label: 'G', remainingPercent: 0, resetAt: null }]);
    });
  });
});
