import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  HttpException,
  Injectable,
  RequestTimeoutException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFile } from 'node:fs/promises';
import {
  isCut,
  nativeCompletion,
  replyContent,
  type GatewayChoice,
  type NativeCall,
} from './agent-gateway-reply';
import {
  DEFAULT_VISION_MODEL_PATTERNS,
  visionModelMatcher,
} from './agent-model-patterns';

export interface GatewayModel {
  id: string;
  vision: boolean;
}

/** One quota window of a provider account, e.g. "Gemini (5h)". */
export interface QuotaWindow {
  key: string;
  label: string;
  remainingPercent: number;
  resetAt: string | null;
}

export interface RouterAccountUsage {
  provider: string;
  name: string;
  plan?: string;
  quotas: QuotaWindow[];
  error?: string;
}

/** Remaining provider quota read from the 9Router dashboard. */
export interface RouterUsage {
  /** False when no dashboard password is configured. */
  configured: boolean;
  accounts: RouterAccountUsage[];
  message?: string;
  fetchedAt: string;
}

/** Providers whose remaining quota the 9Router dashboard reports. */
const QUOTA_PROVIDERS = new Set(['antigravity']);
const USAGE_CACHE_MS = 60_000;
const USAGE_ERROR_CACHE_MS = 15_000;
/** 9Router dashboard sessions last 24 hours. */
const ROUTER_SESSION_MS = 20 * 60 * 60 * 1000;
const ROUTER_TIMEOUT_MS = 10_000;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Quota windows of a 9Router usage reply ({quotas:{key:{remainingPercentage,…}}}). */
export function parseRouterQuotas(body: unknown): QuotaWindow[] {
  const root = record(body);
  const source = record(root.quotas ?? root);
  return Object.entries(source).flatMap(([key, value]) => {
    const item = record(value);
    const remaining = Number(item.remainingPercentage);
    if (item.remainingPercentage == null || !Number.isFinite(remaining))
      return [];
    return [
      {
        key,
        label: typeof item.displayName === 'string' ? item.displayName : key,
        remainingPercent: Math.round(Math.min(100, Math.max(0, remaining))),
        resetAt: typeof item.resetAt === 'string' ? item.resetAt : null,
      },
    ];
  });
}

const MAX_RESPONSE_BYTES = 4_000_000;

/** How long the gateway model list is reused by completions. */
const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;

@Injectable()
export class AgentGatewayService {
  private modelCache?: { models: GatewayModel[]; expiresAt: number };
  private usageCache?: { value: RouterUsage; expiresAt: number };
  private routerSession?: { cookie: string; expiresAt: number };
  constructor(private readonly config: ConfigService) {}

  /** The tool-using agent loop (AI_AGENT_LOOP, default on). */
  agentLoopEnabled() {
    const value = this.config.get<unknown>('AI_AGENT_LOOP');
    return value !== false && String(value ?? 'true').toLowerCase() !== 'false';
  }

  /**
   * Tool protocol of the agent loop: AI_TOOL_PROTOCOL native|json (default
   * json). Native calls are opt-in: through 9Router (Kiro) Claude often ends a
   * native reply after its reasoning with no tool call (agent-eval, 30/11/2026).
   */
  toolProtocol(_model?: string): 'native' | 'json' {
    const value = String(
      this.config.get<unknown>('AI_TOOL_PROTOCOL') ?? 'json',
    ).toLowerCase();
    return value === 'native' ? 'native' : 'json';
  }

  /** Whether the gateway lists a model as reading images. */
  async modelReadsImages(model?: string, signal?: AbortSignal) {
    const wanted = model || this.config.get<string>('AI_MODEL') || undefined;
    try {
      const models = await this.knownModels(signal, wanted);
      const selected = wanted || models[0]?.id;
      return Boolean(models.find((item) => item.id === selected)?.vision);
    } catch {
      return false;
    }
  }

  private visionPatterns(): readonly string[] {
    const configured = this.config.get<unknown>('AI_VISION_MODELS');
    const patterns = Array.isArray(configured)
      ? configured.filter((item): item is string => typeof item === 'string')
      : typeof configured === 'string'
        ? configured.split(',').map((item) => item.trim())
        : [];
    const usable = patterns.filter(Boolean);
    return usable.length ? usable : DEFAULT_VISION_MODEL_PATTERNS;
  }

  /**
   * Position of a model in AI_MODELS (id patterns), -1 when it is not offered.
   * Without AI_MODELS every 9Router model is offered in gateway order.
   */
  private allowedModelRank() {
    const configured = this.config.get<unknown>('AI_MODELS');
    const patterns = Array.isArray(configured)
      ? configured.filter((item): item is string => typeof item === 'string')
      : [];
    if (!patterns.length) return (_id: string) => 0;
    const matchers = patterns.map((pattern) => visionModelMatcher([pattern]));
    return (id: string) => matchers.findIndex((matches) => matches(id));
  }

  private baseUrl() {
    return this.config
      .get<string>('AI_BASE_URL', 'http://127.0.0.1:20128/v1')
      .replace(/\/$/, '');
  }

  private async request(
    path: string,
    body?: unknown,
    externalSignal?: AbortSignal,
  ): Promise<unknown> {
    let key = this.config.get<string>('AI_API_KEY');
    const local =
      this.config.get<string>('NODE_ENV') !== 'production' &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(
        new URL(this.baseUrl()).hostname,
      );
    const keyFile =
      this.config.get<string>('AI_API_KEY_FILE') ||
      (local ? '.local/9router-api-key' : undefined);
    if (!key && keyFile) {
      try {
        key = (await readFile(keyFile, 'utf8')).trim();
      } catch {
        /* Auth failure below gives a safe actionable message. */
      }
    }
    let response: Response;
    const timeoutSignal = AbortSignal.timeout(
      body ? Number(this.config.get('AI_TIMEOUT_MS', 120000)) : 5000,
    );
    const signal = externalSignal
      ? AbortSignal.any([externalSignal, timeoutSignal])
      : timeoutSignal;
    try {
      response = await fetch(`${this.baseUrl()}${path}`, {
        method: body ? 'POST' : 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-9Router-Token-Saver': 'off',
          ...(key ? { Authorization: `Bearer ${key}` } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal,
        redirect: 'error',
      });
    } catch (error) {
      throw this.transportException(
        error,
        externalSignal,
        timeoutSignal,
        false,
      );
    }
    if (!response.ok) {
      // Do not expose upstream bodies, which may contain provider credentials.
      const message =
        response.status === 401 || response.status === 403
          ? '9Router từ chối xác thực. Kiểm tra AI_API_KEY trên máy chủ.'
          : response.status === 429
            ? 'Model đang giới hạn lượt gọi. Hãy thử lại hoặc chọn model khác.'
            : `9Router trả lỗi ${response.status}. Kiểm tra provider/model trong dashboard.`;
      throw new BadGatewayException(message);
    }

    let raw: string;
    try {
      raw = await this.readResponseBody(response);
    } catch (error) {
      throw this.transportException(error, externalSignal, timeoutSignal, true);
    }
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      throw new BadGatewayException('9Router trả dữ liệu không hợp lệ.');
    }
  }

  private transportException(
    error: unknown,
    externalSignal: AbortSignal | undefined,
    timeoutSignal: AbortSignal,
    responseStarted: boolean,
  ): HttpException {
    if (error instanceof HttpException) return error;
    if (externalSignal?.aborted)
      return new RequestTimeoutException('Yêu cầu AI đã bị hủy.');
    if (timeoutSignal.aborted)
      return new GatewayTimeoutException(
        '9Router phản hồi quá thời gian. FineDesign vẫn hoạt động; hãy kiểm tra dịch vụ AI rồi thử lại.',
      );
    if (responseStarted)
      return new BadGatewayException(
        'Mất kết nối 9Router trong lúc nhận phản hồi. Hãy thử lại sau.',
      );
    return new ServiceUnavailableException(
      'Không kết nối được 9Router. FineDesign vẫn hoạt động; hãy kiểm tra 9Router và AI_BASE_URL trên máy chủ.',
    );
  }

  private async readResponseBody(response: Response): Promise<string> {
    const contentLength = Number(response.headers.get('content-length'));
    if (Number.isFinite(contentLength) && contentLength > MAX_RESPONSE_BYTES)
      throw new BadGatewayException(
        'Phản hồi AI quá lớn. Hãy yêu cầu thay đổi nhỏ hơn.',
      );

    if (!response.body) return '';
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let bytes = 0;
    let raw = '';
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_RESPONSE_BYTES) {
          await reader.cancel().catch(() => undefined);
          throw new BadGatewayException(
            'Phản hồi AI quá lớn. Hãy yêu cầu thay đổi nhỏ hơn.',
          );
        }
        raw += decoder.decode(value, { stream: true });
      }
      return raw + decoder.decode();
    } finally {
      reader.releaseLock();
    }
  }

  async models(signal?: AbortSignal): Promise<GatewayModel[]> {
    const body = (await this.request('/models', undefined, signal)) as {
      data?: { id?: unknown; capabilities?: { vision?: boolean } }[];
    };
    if (!Array.isArray(body?.data))
      throw new BadGatewayException('Danh sách model không hợp lệ.');
    const reportsVision = visionModelMatcher(this.visionPatterns());
    const allowed = this.allowedModelRank();
    const models = body.data
      .filter((model) => typeof model?.id === 'string')
      .filter((model) => allowed(model.id as string) >= 0)
      .sort((a, b) => allowed(a.id as string) - allowed(b.id as string))
      .map((model) => {
        const id = model.id as string;
        const reported = model.capabilities?.vision;
        // The gateway's own capability wins; patterns only fill in what it omits.
        return {
          id,
          vision: typeof reported === 'boolean' ? reported : reportsVision(id),
        };
      });
    if (!models.length)
      throw new BadGatewayException('9Router không có model khả dụng.');
    this.modelCache = { models, expiresAt: Date.now() + MODEL_CACHE_TTL_MS };
    return models;
  }

  /** Dashboard password (AI_ROUTER_PASSWORD or AI_ROUTER_PASSWORD_FILE); quota stays hidden without it. */
  private async routerPassword() {
    const password = this.config.get<string>('AI_ROUTER_PASSWORD');
    if (password) return password;
    const file = this.config.get<string>('AI_ROUTER_PASSWORD_FILE');
    if (!file) return undefined;
    try {
      return (await readFile(file, 'utf8')).trim() || undefined;
    } catch {
      return undefined;
    }
  }

  private routerOrigin() {
    return new URL(this.baseUrl()).origin;
  }

  private async routerLogin(password: string) {
    if (this.routerSession && this.routerSession.expiresAt > Date.now())
      return this.routerSession.cookie;
    const response = await fetch(`${this.routerOrigin()}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
      signal: AbortSignal.timeout(ROUTER_TIMEOUT_MS),
      redirect: 'error',
    });
    if (!response.ok)
      throw new Error(
        response.status === 401
          ? 'Sai mật khẩu dashboard 9Router (AI_ROUTER_PASSWORD).'
          : `Đăng nhập dashboard 9Router lỗi ${response.status}.`,
      );
    const cookie = response.headers
      .getSetCookie()
      .map((item) => /^auth_token=([^;]+)/.exec(item)?.[1])
      .find(Boolean);
    if (!cookie) throw new Error('9Router không trả phiên đăng nhập.');
    this.routerSession = {
      cookie,
      expiresAt: Date.now() + ROUTER_SESSION_MS,
    };
    return cookie;
  }

  private async routerGet(
    path: string,
    password: string,
    retry = true,
  ): Promise<unknown> {
    const cookie = await this.routerLogin(password);
    const response = await fetch(`${this.routerOrigin()}${path}`, {
      headers: { Cookie: `auth_token=${cookie}` },
      signal: AbortSignal.timeout(ROUTER_TIMEOUT_MS),
      redirect: 'error',
    });
    if (response.status === 401 && retry) {
      this.routerSession = undefined;
      return this.routerGet(path, password, false);
    }
    if (!response.ok) throw new Error(`9Router trả lỗi ${response.status}.`);
    return response.json();
  }

  /** Remaining quota of each active Antigravity account in 9Router. */
  async usage(): Promise<RouterUsage> {
    if (this.usageCache && this.usageCache.expiresAt > Date.now())
      return this.usageCache.value;
    const fetchedAt = new Date().toISOString();
    const password = await this.routerPassword();
    if (!password) return { configured: false, accounts: [], fetchedAt };
    let value: RouterUsage;
    try {
      const body = record(await this.routerGet('/api/providers', password));
      const connections = (
        Array.isArray(body.connections) ? body.connections : []
      )
        .map(record)
        .filter(
          (item) =>
            QUOTA_PROVIDERS.has(String(item.provider)) &&
            item.isActive !== false &&
            typeof item.id === 'string',
        );
      const accounts = await Promise.all(
        connections.map(async (item): Promise<RouterAccountUsage> => {
          const id = item.id as string;
          const account = {
            provider: String(item.provider),
            name: String(item.displayName || item.name || id.slice(0, 8)),
          };
          try {
            const usage = record(
              await this.routerGet(
                `/api/usage/${encodeURIComponent(id)}`,
                password,
              ),
            );
            const quotas = parseRouterQuotas(usage);
            return {
              ...account,
              ...(typeof usage.plan === 'string' ? { plan: usage.plan } : {}),
              quotas,
              ...(!quotas.length && typeof usage.message === 'string'
                ? { error: usage.message.slice(0, 300) }
                : {}),
            };
          } catch (error) {
            return {
              ...account,
              quotas: [],
              error: error instanceof Error ? error.message : String(error),
            };
          }
        }),
      );
      value = { configured: true, accounts, fetchedAt };
    } catch (error) {
      value = {
        configured: true,
        accounts: [],
        message:
          error instanceof Error && !(error.name === 'TypeError')
            ? error.message
            : 'Không đọc được quota từ dashboard 9Router.',
        fetchedAt,
      };
    }
    const failed = Boolean(value.message);
    this.usageCache = {
      value,
      expiresAt: Date.now() + (failed ? USAGE_ERROR_CACHE_MS : USAGE_CACHE_MS),
    };
    return value;
  }

  async status() {
    const start = Date.now();
    try {
      const models = await this.models();
      const configured = this.config.get<string>('AI_MODEL', '');
      return {
        connected: true,
        models,
        defaultModel: models.some((m) => m.id === configured)
          ? configured
          : (models[0]?.id ?? ''),
        message:
          'Đã kết nối 9Router. Khả năng sinh nội dung phụ thuộc provider đã cấu hình.',
        baseUrl: this.baseUrl(),
        latencyMs: Date.now() - start,
      };
    } catch (error) {
      return {
        connected: false,
        models: [] as GatewayModel[],
        defaultModel: '',
        message:
          error instanceof Error
            ? error.message
            : 'Không kết nối được 9Router.',
        baseUrl: this.baseUrl(),
        latencyMs: Date.now() - start,
      };
    }
  }

  /**
   * Model list for completions, cached so a chat turn does not wait for an
   * extra gateway round trip. A model missing from the cache refreshes it once.
   */
  private async knownModels(signal?: AbortSignal, wanted?: string) {
    const cached = this.modelCache;
    if (
      cached &&
      cached.expiresAt > Date.now() &&
      (!wanted || cached.models.some((item) => item.id === wanted))
    )
      return cached.models;
    return this.models(signal);
  }

  async complete(
    model: string | undefined,
    messages: unknown[],
    hasImages: boolean,
    options: {
      maxTokens?: number;
      signal?: AbortSignal;
      tools?: unknown[];
    } = {},
  ): Promise<{ content: string; model: string; toolCalls?: NativeCall[] }> {
    const wanted = model || this.config.get<string>('AI_MODEL') || undefined;
    const models = await this.knownModels(options.signal, wanted);
    const selected = wanted || models[0]?.id;
    const available = models.find((item) => item.id === selected);
    if (!available)
      throw new BadRequestException('Chọn một model đang có trong 9Router.');
    if (hasImages && !available.vision)
      throw new BadRequestException(
        'Model này chưa công bố hỗ trợ ảnh. Chọn model có Vision.',
      );
    const reasoningEffort = this.config.get<string>('AI_REASONING_EFFORT');
    const ask = async () =>
      (
        (await this.request(
          '/chat/completions',
          {
            model: selected,
            messages,
            stream: false,
            max_tokens: options.maxTokens ?? 16000,
            ...(options.tools?.length
              ? { tools: options.tools, tool_choice: 'auto' }
              : { response_format: { type: 'json_object' } }),
            ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
          },
          options.signal,
        )) as { choices?: GatewayChoice[] }
      )?.choices?.[0];
    let choice = await ask();
    if (options.tools?.length) return nativeCompletion(choice, ask, selected);
    // Gemini through 9Router often ends with "malformed_function_call" when the
    // prompt describes many tools; the content is usually fine, and an empty
    // one mostly comes back on a second try.
    if (!replyContent(choice) && !isCut(choice)) choice = await ask();
    if (isCut(choice))
      throw new BadGatewayException(
        'Kết quả bị cắt do giới hạn token. Hãy chia yêu cầu thành các phần nhỏ.',
      );
    const content = replyContent(choice);
    if (!content)
      throw new BadGatewayException(
        // Gemini stops this way when it writes broken JSON (often a big HTML widget).
        choice?.finish_reason === 'malformed_function_call'
          ? `Model ${selected} tạo JSON hỏng (malformed_function_call). Hãy thử lại, chia nhỏ yêu cầu hoặc chọn model khác (ví dụ Claude).`
          : `Model không trả nội dung${choice?.finish_reason ? ` (${choice.finish_reason})` : ''}.`,
      );
    return { content, model: selected };
  }
}
