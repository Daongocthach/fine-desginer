import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { ChainableCommander } from 'ioredis';
import { RedisService } from '../../database/redis.service';
import { TAG_DEMAND_TTL_MS, TAG_VALUES_TTL_MS } from './tag-values.constants';

/** Latest reading of one OPC UA node. */
export interface StoredTagValue {
  value: unknown;
  quality: string;
  /** Source (or server) timestamp reported by the PLC, ISO 8601. */
  timestamp: string;
  /** When this backend read it (epoch ms), to detect stale entries. */
  readAt: number;
}

export interface WatchedValues {
  values: Map<string, StoredTagValue>;
  /** Last read error of the datasource, while it is recent. */
  error?: string;
}

/**
 * Live tag values shared by every API instance: clients are served from
 * Redis and a PLC is polled once per interval, however many clients or
 * instances there are. Values are keyed by OPC UA NodeId per datasource, so
 * tags of different projects on the same node share one reading.
 *
 *   tv:active        ZSET   datasourceId -> last time any of its nodes was requested
 *   tv:{id}:demand   ZSET   nodeId       -> last time a client requested it
 *   tv:{id}:values   HASH   nodeId       -> StoredTagValue (JSON)
 *   tv:{id}:error    STRING last read error, short TTL
 *   tv:{id}:poll     STRING poll claim for the current interval (SET NX PX)
 *
 * Without Redis (disabled or unreachable) the same state is kept in memory,
 * which is correct for a single instance.
 */
@Injectable()
export class TagValueStore {
  private readonly owner = randomUUID();
  private readonly local = new LocalTagValues();

  constructor(private readonly redis: RedisService) {}

  /** Marks nodes as watched now and returns their stored readings. */
  async watch(
    datasourceId: string,
    nodeIds: string[],
    now = Date.now(),
  ): Promise<WatchedValues> {
    if (!nodeIds.length) return { values: new Map() };
    const shared = await this.redis.run('tag watch', async (client) => {
      const demand = this.key(datasourceId, 'demand');
      const [, , , raw, error] = await exec(
        client
          .pipeline()
          .zadd(this.redis.key('tv:active'), now, datasourceId)
          .zadd(demand, ...nodeIds.flatMap((nodeId) => [now, nodeId]))
          .pexpire(demand, TAG_DEMAND_TTL_MS * 2)
          .hmget(this.key(datasourceId, 'values'), ...nodeIds)
          .get(this.key(datasourceId, 'error')),
      );
      return {
        values: parseValues(nodeIds, raw as Array<string | null>),
        error: (error as string | null) ?? undefined,
      };
    });
    return shared ?? this.local.watch(datasourceId, nodeIds, now);
  }

  /** Nodes requested since `since`; forgets older ones and their values. */
  async demanded(datasourceId: string, since: number): Promise<string[]> {
    const shared = await this.redis.run('tag demand', async (client) => {
      const demand = this.key(datasourceId, 'demand');
      const [expired, current] = (await exec(
        client
          .pipeline()
          .zrangebyscore(demand, '-inf', `(${since}`)
          .zrangebyscore(demand, since, '+inf'),
      )) as [string[], string[]];
      if (expired.length) {
        await exec(
          client
            .pipeline()
            .zremrangebyscore(demand, '-inf', `(${since}`)
            .hdel(this.key(datasourceId, 'values'), ...expired),
        );
      }
      return current;
    });
    return shared ?? this.local.demanded(datasourceId, since);
  }

  /** Datasources with nodes requested since `since`; forgets the others. */
  async activeDatasources(since: number): Promise<string[]> {
    const shared = await this.redis.run('tag active', async (client) => {
      const active = this.redis.key('tv:active');
      const [ids] = await exec(
        client
          .pipeline()
          .zrangebyscore(active, since, '+inf')
          .zremrangebyscore(active, '-inf', `(${since}`),
      );
      return ids as string[];
    });
    return shared ?? this.local.activeDatasources(since);
  }

  /** Stores fresh readings and clears the datasource's read error. */
  async write(
    datasourceId: string,
    readings: Map<string, StoredTagValue>,
  ): Promise<void> {
    if (!readings.size) return;
    const shared = await this.redis.run('tag write', async (client) => {
      const values = this.key(datasourceId, 'values');
      await exec(
        client
          .pipeline()
          .hset(
            values,
            Object.fromEntries(
              Array.from(readings, ([nodeId, value]) => [
                nodeId,
                JSON.stringify(value),
              ]),
            ),
          )
          .pexpire(values, TAG_VALUES_TTL_MS)
          .del(this.key(datasourceId, 'error')),
      );
      return true;
    });
    if (!shared) this.local.write(datasourceId, readings);
  }

  async setError(
    datasourceId: string,
    message: string,
    ttlMs: number,
  ): Promise<void> {
    const shared = await this.redis.run('tag error', async (client) => {
      await client.set(this.key(datasourceId, 'error'), message, 'PX', ttlMs);
      return true;
    });
    if (!shared) this.local.setError(datasourceId, message, Date.now() + ttlMs);
  }

  /** True for exactly one API instance per datasource and poll interval. */
  async claimPoll(datasourceId: string, ttlMs: number): Promise<boolean> {
    const claimed = await this.redis.run(
      'tag poll claim',
      async (client) =>
        (await client.set(
          this.key(datasourceId, 'poll'),
          this.owner,
          'PX',
          ttlMs,
          'NX',
        )) === 'OK',
    );
    // Without Redis this instance is the only poller.
    return claimed ?? true;
  }

  /**
   * Ends this instance's poll claim: it is kept for the rest of the interval
   * (so the next poll starts on time) or released when the interval is over.
   */
  async finishPoll(datasourceId: string, remainingMs: number): Promise<void> {
    await this.redis.run('tag poll finish', async (client) => {
      await client.eval(
        `if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
         if tonumber(ARGV[2]) > 0 then return redis.call('PEXPIRE', KEYS[1], ARGV[2]) end
         return redis.call('DEL', KEYS[1])`,
        1,
        this.key(datasourceId, 'poll'),
        this.owner,
        String(Math.max(0, Math.floor(remainingMs))),
      );
      return true;
    });
  }

  /** Forgets a datasource entirely, e.g. after its connection changed. */
  async clear(datasourceId: string): Promise<void> {
    this.local.clear(datasourceId);
    await this.redis.run('tag clear', async (client) => {
      await exec(
        client
          .pipeline()
          .del(
            ...['values', 'demand', 'error', 'poll'].map((part) =>
              this.key(datasourceId, part),
            ),
          )
          .zrem(this.redis.key('tv:active'), datasourceId),
      );
      return true;
    });
  }

  private key(datasourceId: string, part: string): string {
    return this.redis.key(`tv:${datasourceId}:${part}`);
  }
}

/** Runs a pipeline and fails if any of its commands failed. */
async function exec(pipeline: ChainableCommander): Promise<unknown[]> {
  const results = (await pipeline.exec()) ?? [];
  return results.map(([error, result]) => {
    if (error) throw error;
    return result;
  });
}

function parseValues(
  nodeIds: string[],
  raw: Array<string | null>,
): Map<string, StoredTagValue> {
  const values = new Map<string, StoredTagValue>();
  nodeIds.forEach((nodeId, index) => {
    const item = raw[index];
    if (!item) return;
    try {
      values.set(nodeId, JSON.parse(item) as StoredTagValue);
    } catch {
      // A corrupt entry counts as missing and is read again.
    }
  });
  return values;
}

/** In-memory equivalent of the Redis layout, for a single instance. */
class LocalTagValues {
  private readonly active = new Map<string, number>();
  private readonly demand = new Map<string, Map<string, number>>();
  private readonly values = new Map<string, Map<string, StoredTagValue>>();
  private readonly errors = new Map<
    string,
    { message: string; expiresAt: number }
  >();

  watch(datasourceId: string, nodeIds: string[], now: number): WatchedValues {
    this.active.set(datasourceId, now);
    const demand = this.demand.get(datasourceId) ?? new Map<string, number>();
    this.demand.set(datasourceId, demand);
    const stored = this.values.get(datasourceId);
    const values = new Map<string, StoredTagValue>();
    for (const nodeId of nodeIds) {
      demand.set(nodeId, now);
      const value = stored?.get(nodeId);
      if (value) values.set(nodeId, value);
    }
    const error = this.errors.get(datasourceId);
    return {
      values,
      error: error && error.expiresAt > now ? error.message : undefined,
    };
  }

  demanded(datasourceId: string, since: number): string[] {
    const demand = this.demand.get(datasourceId);
    if (!demand) return [];
    const current: string[] = [];
    for (const [nodeId, requestedAt] of demand) {
      if (requestedAt >= since) {
        current.push(nodeId);
      } else {
        demand.delete(nodeId);
        this.values.get(datasourceId)?.delete(nodeId);
      }
    }
    return current;
  }

  activeDatasources(since: number): string[] {
    const current: string[] = [];
    for (const [datasourceId, requestedAt] of this.active) {
      if (requestedAt >= since) current.push(datasourceId);
      else this.clear(datasourceId);
    }
    return current;
  }

  write(datasourceId: string, readings: Map<string, StoredTagValue>): void {
    const values =
      this.values.get(datasourceId) ?? new Map<string, StoredTagValue>();
    for (const [nodeId, value] of readings) values.set(nodeId, value);
    this.values.set(datasourceId, values);
    this.errors.delete(datasourceId);
  }

  setError(datasourceId: string, message: string, expiresAt: number): void {
    this.errors.set(datasourceId, { message, expiresAt });
  }

  clear(datasourceId: string): void {
    this.active.delete(datasourceId);
    this.demand.delete(datasourceId);
    this.values.delete(datasourceId);
    this.errors.delete(datasourceId);
  }
}
