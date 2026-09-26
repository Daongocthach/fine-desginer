import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFile } from 'node:fs/promises';

export interface GatewayModel {
  id: string;
  vision: boolean;
}

@Injectable()
export class AgentGatewayService {
  constructor(private readonly config: ConfigService) {}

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
    } catch {
      throw new ServiceUnavailableException(
        'Không kết nối được 9Router hoặc yêu cầu đã hết thời gian. Kiểm tra 9Router và AI_BASE_URL trên máy chủ.',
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
    const raw = await response.text();
    if (raw.length > 4_000_000)
      throw new BadGatewayException(
        'Phản hồi AI quá lớn. Hãy yêu cầu thay đổi nhỏ hơn.',
      );
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      throw new BadGatewayException('9Router trả dữ liệu không hợp lệ.');
    }
  }

  async models(signal?: AbortSignal): Promise<GatewayModel[]> {
    const body = (await this.request('/models', undefined, signal)) as {
      data?: { id?: unknown; capabilities?: { vision?: boolean } }[];
    };
    if (!Array.isArray(body?.data))
      throw new BadGatewayException('Danh sách model không hợp lệ.');
    return body.data
      .filter((model) => typeof model?.id === 'string')
      .map((model) => ({
        id: model.id as string,
        vision: model.capabilities?.vision === true,
      }));
  }

  async status() {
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
      };
    }
  }

  async complete(
    model: string | undefined,
    messages: unknown[],
    hasImages: boolean,
    options: { maxTokens?: number; signal?: AbortSignal } = {},
  ) {
    const models = await this.models(options.signal);
    const selected =
      model || this.config.get<string>('AI_MODEL') || models[0]?.id;
    const available = models.find((item) => item.id === selected);
    if (!available)
      throw new BadRequestException('Chọn một model đang có trong 9Router.');
    if (hasImages && !available.vision)
      throw new BadRequestException(
        'Model này chưa công bố hỗ trợ ảnh. Chọn model có Vision.',
      );
    const result = (await this.request(
      '/chat/completions',
      {
        model: selected,
        messages,
        stream: false,
        max_tokens: options.maxTokens ?? 16000,
        response_format: { type: 'json_object' },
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
