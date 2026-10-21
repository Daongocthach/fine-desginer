import {
  Injectable,
  Logger,
  OnApplicationShutdown,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

export type RedisStatus = 'up' | 'down' | 'disabled';

export interface RedisHealth {
  connected: boolean;
  status: RedisStatus;
  message: string;
  latencyMs: number;
}

// No host or error detail: the health endpoint is public.
const HEALTH_MESSAGES: Record<RedisStatus, string> = {
  up: 'Đã kết nối Redis.',
  down: 'Không kết nối được Redis; đang dùng cache trong bộ nhớ.',
  disabled: 'Redis đang tắt (REDIS_URL trống); đang dùng cache trong bộ nhớ.',
};

/**
 * Shared Redis client. Redis is optional: without REDIS_URL, or while the
 * server is unreachable, every call is a no-op/miss so callers can fall back
 * to their in-process behaviour instead of failing requests.
 */
@Injectable()
export class RedisService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis | null;
  private readonly prefix: string;
  /** Last reported error, so a down server is logged once, not every retry. */
  private lastError: string | null = null;
  private readonly lastWarnAt = new Map<string, number>();

  constructor(config: ConfigService) {
    const url = config.get<string>('REDIS_URL');
    this.prefix = config.get<string>('REDIS_KEY_PREFIX') ?? 'fine:';
    this.client = url
      ? new Redis(url, {
          connectionName: 'fine-designer-server',
          lazyConnect: true,
          // Fail fast instead of queueing commands while disconnected.
          enableOfflineQueue: false,
          maxRetriesPerRequest: 1,
          connectTimeout: 5_000,
          // A stalled server must not hang tag reads or the health check.
          commandTimeout: 1_000,
          retryStrategy: (times) => Math.min(times * 500, 5_000),
        })
      : null;
    this.client?.on('error', (error: Error) => {
      if (error.message === this.lastError) return;
      this.lastError = error.message;
      this.logger.warn(`Redis error: ${error.message}`);
    });
    this.client?.on('ready', () => {
      if (this.lastError) this.logger.log('Redis connection restored');
      this.lastError = null;
    });
  }

  get enabled(): boolean {
    return this.client !== null;
  }

  /** True only when commands can be sent right now. */
  get ready(): boolean {
    return this.client?.status === 'ready';
  }

  async onModuleInit(): Promise<void> {
    if (!this.client) {
      this.logger.log('REDIS_URL not set; Redis features are disabled');
      return;
    }
    try {
      await this.client.connect();
      this.logger.log('Connected to Redis');
    } catch (error) {
      // Keep booting; ioredis keeps reconnecting in the background.
      this.logger.warn(
        `Redis unavailable at startup: ${(error as Error).message}`,
      );
    }
  }

  /**
   * Global modules are destroyed first, so closing here (after every
   * onModuleDestroy) lets the collector and monitoring release their leases.
   */
  async onApplicationShutdown(): Promise<void> {
    if (!this.client) return;
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
  }

  async ping(): Promise<RedisStatus> {
    if (!this.client) return 'disabled';
    if (!this.ready) return 'down';
    try {
      return (await this.client.ping()) === 'PONG' ? 'up' : 'down';
    } catch {
      return 'down';
    }
  }

  async health(): Promise<RedisHealth> {
    const start = performance.now();
    const status = await this.ping();
    return {
      connected: status === 'up',
      status,
      message: HEALTH_MESSAGES[status],
      latencyMs:
        status === 'disabled' ? 0 : Math.round(performance.now() - start),
    };
  }

  /** Full key name including the configured prefix. */
  key(name: string): string {
    return this.prefix + name;
  }

  /**
   * Runs commands on the shared client. Resolves to undefined when Redis is
   * disabled, disconnected or the commands fail, so callers can fall back.
   */
  async run<T>(
    label: string,
    operation: (client: Redis) => Promise<T>,
  ): Promise<T | undefined> {
    if (!this.ready) return undefined;
    try {
      return await operation(this.client!);
    } catch (error) {
      this.warnThrottled(label, error);
      return undefined;
    }
  }

  /** Callers poll every second; log each kind of failure at most every 30s. */
  private warnThrottled(label: string, error: unknown): void {
    const now = Date.now();
    if (now - (this.lastWarnAt.get(label) ?? 0) < 30_000) return;
    this.lastWarnAt.set(label, now);
    this.logger.warn(`Redis ${label} failed: ${(error as Error).message}`);
  }
}
