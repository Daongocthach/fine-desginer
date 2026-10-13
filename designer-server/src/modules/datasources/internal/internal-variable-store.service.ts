import { Injectable } from '@nestjs/common';
import { RedisService } from '../../../database/redis.service';
import type { StoredTagValue } from '../tag-value-store.service';

/**
 * Current values of internal variables. Unlike TagValueStore (a cache of PLC
 * readings that expires), this is where the values live: they never expire
 * and are only removed with the variable or its datasource.
 *
 *   iv:{datasourceId}  HASH  value key -> StoredTagValue (JSON)
 *
 * Without Redis the values are kept in memory (single instance) and start
 * over as null after a restart.
 */
@Injectable()
export class InternalVariableStore {
  private readonly local = new Map<string, Map<string, StoredTagValue>>();

  constructor(private readonly redis: RedisService) {}

  async read(
    datasourceId: string,
    keys: string[],
  ): Promise<Map<string, StoredTagValue>> {
    if (!keys.length) return new Map();
    const shared = await this.redis.run('variable read', async (client) => {
      const raw = await client.hmget(this.key(datasourceId), ...keys);
      const values = new Map<string, StoredTagValue>();
      keys.forEach((key, index) => {
        const item = raw[index];
        if (!item) return;
        try {
          values.set(key, JSON.parse(item) as StoredTagValue);
        } catch {
          // A corrupt entry reads as never written (null).
        }
      });
      return values;
    });
    if (shared) return shared;
    const local = this.local.get(datasourceId);
    const values = new Map<string, StoredTagValue>();
    for (const key of keys) {
      const value = local?.get(key);
      if (value) values.set(key, value);
    }
    return values;
  }

  async write(
    datasourceId: string,
    key: string,
    value: StoredTagValue,
  ): Promise<void> {
    const shared = await this.redis.run('variable write', async (client) => {
      await client.hset(this.key(datasourceId), key, JSON.stringify(value));
      return true;
    });
    if (shared) return;
    const local = this.local.get(datasourceId) ?? new Map();
    local.set(key, value);
    this.local.set(datasourceId, local);
  }

  async remove(datasourceId: string, keys: string[]): Promise<void> {
    if (!keys.length) return;
    this.local.get(datasourceId)?.forEach((_, key, map) => {
      if (keys.includes(key)) map.delete(key);
    });
    await this.redis.run('variable remove', async (client) => {
      await client.hdel(this.key(datasourceId), ...keys);
      return true;
    });
  }

  /** Forgets every value of a datasource (deleted). */
  async clear(datasourceId: string): Promise<void> {
    this.local.delete(datasourceId);
    await this.redis.run('variable clear', async (client) => {
      await client.del(this.key(datasourceId));
      return true;
    });
  }

  private key(datasourceId: string): string {
    return this.redis.key(`iv:${datasourceId}`);
  }
}
