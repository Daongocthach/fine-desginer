import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';

/**
 * Shared Redis client. Redis is optional: without REDIS_URL, or while the
 * server is unreachable, every call is a no-op/miss so callers can fall back
 * to their in-process behaviour instead of failing requests.
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis | null;
  private readonly prefix: string;

  constructor(config: ConfigService) {
    const url = config.get<string>('REDIS_URL');
    this.prefix = config.get<string>('REDIS_KEY_PREFIX') ?? 'fine:';
    this.client = url
      ? new Redis(url, {
          lazyConnect: true,
          // Fail fast instead of queueing commands while disconnected.
          enableOfflineQueue: false,
          maxRetriesPerRequest: 1,
          connectTimeout: 5_000,
          retryStrategy: (times) => Math.min(times * 500, 5_000),
        })
      : null;
    this.client?.on('error', (error: Error) =>
      this.logger.warn(`Redis error: ${error.message}`),
    );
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

  async onModuleDestroy(): Promise<void> {
    if (!this.client) return;
    try {
      await this.client.quit();
    } catch {
      this.client.disconnect();
    }
  }

  async ping(): Promise<'up' | 'down' | 'disabled'> {
    if (!this.client) return 'disabled';
    if (!this.ready) return 'down';
    try {
      return (await this.client.ping()) === 'PONG' ? 'up' : 'down';
    } catch {
      return 'down';
    }
  }

  async getJson<T>(key: string): Promise<T | undefined> {
    if (!this.ready) return undefined;
    try {
      const raw = await this.client!.get(this.prefix + key);
      return raw === null ? undefined : (JSON.parse(raw) as T);
    } catch (error) {
      this.logger.warn(`Redis GET failed: ${(error as Error).message}`);
      return undefined;
    }
  }

  async setJson(key: string, value: unknown, ttlMs: number): Promise<void> {
    if (!this.ready) return;
    try {
      await this.client!.set(
        this.prefix + key,
        JSON.stringify(value),
        'PX',
        Math.max(1, Math.round(ttlMs)),
      );
    } catch (error) {
      this.logger.warn(`Redis SET failed: ${(error as Error).message}`);
    }
  }

  /** Deletes every key matching a glob pattern (relative to the prefix). */
  async deleteByPattern(pattern: string): Promise<void> {
    if (!this.ready) return;
    const client = this.client!;
    try {
      let cursor = '0';
      do {
        const [next, keys] = await client.scan(
          cursor,
          'MATCH',
          this.prefix + pattern,
          'COUNT',
          200,
        );
        cursor = next;
        if (keys.length) await client.unlink(...keys);
      } while (cursor !== '0');
    } catch (error) {
      this.logger.warn(`Redis delete failed: ${(error as Error).message}`);
    }
  }
}
