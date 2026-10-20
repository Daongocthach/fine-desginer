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

export interface GatewayModel {
  id: string;
  vision: boolean;
}

/**
 * Model families that read images. 9Router often omits `capabilities.vision`,
 * so models it does not describe are matched against these id patterns
 * (`*` matches any text). `AI_VISION_MODELS` replaces the list.
 */
export const DEFAULT_VISION_MODEL_PATTERNS = [
  '*claude-*',
  '*gpt-4o*',
  '*gpt-4.1*',
  '*gpt-5*',
  '*gemini*',
];

export function visionModelMatcher(patterns: readonly string[]) {
  const expressions = patterns.map(
    (pattern) =>
      new RegExp(
        `^${pattern
          .split('*')
          .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
          .join('.*')}$`,
        'i',
      ),
  );
  return (modelId: string) =>
    expressions.some((expression) => expression.test(modelId));
}

const MAX_RESPONSE_BYTES = 4_000_000;

/** How long the gateway model list is reused by completions. */
const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;

@Injectable()
export class AgentGatewayService {
  private modelCache?: { models: GatewayModel[]; expiresAt: number };
  constructor(private readonly config: ConfigService) {}

  /** The tool-using agent loop (AI_AGENT_LOOP, default on). */
  agentLoopEnabled() {
    const value = this.config.get<unknown>('AI_AGENT_LOOP');
    return value !== false && String(value ?? 'true').toLowerCase() !== 'false';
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
        '9Router phản hồi quá thời gian. Fine Designer vẫn hoạt động; hãy kiểm tra dịch vụ AI rồi thử lại.',
      );
    if (responseStarted)
      return new BadGatewayException(
        'Mất kết nối 9Router trong lúc nhận phản hồi. Hãy thử lại sau.',
      );
    return new ServiceUnavailableException(
      'Không kết nối được 9Router. Fine Designer vẫn hoạt động; hãy kiểm tra 9Router và AI_BASE_URL trên máy chủ.',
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
    const models = body.data
      .filter((model) => typeof model?.id === 'string')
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
    options: { maxTokens?: number; signal?: AbortSignal } = {},
  ) {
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
    const result = (await this.request(
      '/chat/completions',
      {
        model: selected,
        messages,
        stream: false,
        max_tokens: options.maxTokens ?? 16000,
        response_format: { type: 'json_object' },
        ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
      },
      options.signal,
    )) as {
      choices?: { message?: { content?: unknown }; finish_reason?: string }[];
    };
    const choice = result?.choices?.[0];
    if (choice?.finish_reason === 'length')
      throw new BadGatewayException(
        'Kết quả bị cắt do giới hạn token. Hãy chia yêu cầu thành các phần nhỏ.',
      );
    const content = choice?.message?.content;
    if (typeof content !== 'string' || !content.trim())
      throw new BadGatewayException('Model không trả nội dung.');
    return { content, model: selected };
  }
}
