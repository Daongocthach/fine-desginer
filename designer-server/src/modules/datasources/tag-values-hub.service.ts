import {
  HttpException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  SubscribeTagValuesDto,
  TagValueConsumer,
  TagValueMode,
} from './dto/read-tag-values.dto';
import { CachedTag, TagMetadataCache } from './tag-metadata-cache.service';
import { simulateTagValue } from './tag-simulation';
import { isLiveDatasourceType, tagValueKey } from './tag-value-key';
import { StoredTagValue, TagValueStore } from './tag-value-store.service';
import {
  TAG_PUSH_HEARTBEAT_MS,
  TAG_PUSH_INTERVAL_MS,
  TAG_PUSH_MAINTENANCE_MS,
  TAG_PUSH_METADATA_MS,
  TAG_WS_MAX_BUFFERED_BYTES,
} from './tag-values.constants';
import {
  TagValueReading,
  TagValuesService,
  connectionBlocked,
} from './tag-values.service';

type DatasourceError = { datasourceId: string; message: string };

/** Messages the server pushes to a client. */
export type TagPushMessage =
  | { type: 'ready' }
  | {
      type: 'snapshot';
      id: number;
      timestamp: string;
      /** Every requested tag that has a reading; replaces earlier values. */
      values: Record<string, TagValueReading>;
      errors: DatasourceError[];
    }
  | {
      type: 'delta';
      id: number;
      timestamp: string;
      /** Only tags whose reading changed. */
      values: Record<string, TagValueReading>;
      /** Present when the datasource errors changed; replaces earlier errors. */
      errors?: DatasourceError[];
    }
  | { type: 'error'; id?: number; code: string; message: string };

/** One connected client, whatever the transport. */
export interface PushClient {
  send(message: TagPushMessage): void;
  /** Bytes queued for the client but not sent yet. */
  readonly bufferedAmount: number;
}

interface Subscription {
  client: PushClient;
  id: number;
  projectId: string;
  mode: TagValueMode;
  consumer: TagValueConsumer;
  tagIds: string[];
  /** Live (OPC UA, Modbus TCP) datasources: value key -> tag IDs. */
  datasources: Map<string, Map<string, string[]>>;
  /** Tags whose values are computed (simulator mode). */
  simulated: CachedTag[];
  /** Addresses and datasources of the tags, to notice edits. */
  metadataKey: string;
  /** Why live values are not read (project state), if they are not. */
  blocked?: string;
  errorsKey: string;
  /** Changes received while a snapshot is being built; null otherwise. */
  pending: Map<string, TagValueReading> | null;
  resyncing: boolean;
  /** Another snapshot is needed (gap, slow client, state change). */
  needsResync: boolean;
  /** When the last message was sent (epoch ms), for heartbeats. */
  lastSentAt: number;
  closed: boolean;
}

/**
 * Pushes live tag values to WebSocket clients. A subscription first gets a
 * snapshot of its tags (the same data as POST /tag-values), then only the
 * tags whose value changed, read from the store's change log every 200 ms.
 * Values of all subscriptions on one datasource are read from the log once
 * per interval, however many clients watch it.
 */
@Injectable()
export class TagValuesHub implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TagValuesHub.name);
  private readonly clients = new Map<PushClient, Map<number, Subscription>>();
  private readonly byDatasource = new Map<string, Set<Subscription>>();
  /** Change log position per watched datasource. */
  private readonly cursors = new Map<string, string>();
  private flushTimer?: NodeJS.Timeout;
  private maintenanceTimer?: NodeJS.Timeout;
  private flushing = false;
  private maintaining = false;
  private lastMetadataCheck = Date.now();

  constructor(
    private readonly prisma: PrismaService,
    private readonly store: TagValueStore,
    private readonly tagValues: TagValuesService,
    private readonly tagMetadata: TagMetadataCache,
  ) {}

  onModuleInit(): void {
    this.flushTimer = setInterval(
      () => void this.flush(),
      TAG_PUSH_INTERVAL_MS,
    );
    this.flushTimer.unref();
    this.maintenanceTimer = setInterval(
      () => void this.maintain(),
      TAG_PUSH_MAINTENANCE_MS,
    );
    this.maintenanceTimer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.flushTimer);
    clearInterval(this.maintenanceTimer);
  }

  hasSubscription(client: PushClient, id: number): boolean {
    return this.clients.get(client)?.has(id) ?? false;
  }

  /** Number of open subscriptions of a client. */
  subscriptionCount(client: PushClient): number {
    return this.clients.get(client)?.size ?? 0;
  }

  /** Projects the client has subscriptions on, to re-check access. */
  projectIds(client: PushClient): string[] {
    return [
      ...new Set(
        Array.from(
          this.clients.get(client)?.values() ?? [],
          (s) => s.projectId,
        ),
      ),
    ];
  }

  /**
   * Starts (or replaces) subscription `dto.id` of a client. Project access
   * must have been checked by the caller.
   */
  async subscribe(
    client: PushClient,
    dto: SubscribeTagValuesDto,
  ): Promise<void> {
    this.unsubscribe(client, dto.id);
    const subscriptions = this.clients.get(client) ?? new Map();
    this.clients.set(client, subscriptions);
    const subscription: Subscription = {
      client,
      id: dto.id,
      projectId: dto.projectId,
      mode: dto.mode ?? 'live',
      consumer: dto.consumer ?? 'designer',
      tagIds: [...new Set(dto.tagIds)],
      datasources: new Map(),
      simulated: [],
      metadataKey: '',
      errorsKey: '',
      pending: null,
      resyncing: false,
      needsResync: false,
      lastSentAt: 0,
      closed: false,
    };
    subscriptions.set(dto.id, subscription);
    await this.resync(subscription);
  }

  unsubscribe(client: PushClient, id: number): void {
    const subscription = this.clients.get(client)?.get(id);
    if (!subscription) return;
    subscription.closed = true;
    this.clients.get(client)!.delete(id);
    this.unindex(subscription);
  }

  disconnect(client: PushClient): void {
    for (const id of [...(this.clients.get(client)?.keys() ?? [])])
      this.unsubscribe(client, id);
    this.clients.delete(client);
  }

  /** Ends the client's subscriptions on a project it may no longer view. */
  revoke(client: PushClient, projectId: string, message: string): void {
    for (const subscription of [
      ...(this.clients.get(client)?.values() ?? []),
    ]) {
      if (subscription.projectId !== projectId) continue;
      this.unsubscribe(client, subscription.id);
      client.send({
        type: 'error',
        id: subscription.id,
        code: 'FORBIDDEN',
        message,
      });
    }
  }

  /** Pushes changes written since the last flush. */
  async flush(): Promise<void> {
    if (this.flushing) return;
    this.flushing = true;
    try {
      await Promise.all(
        Array.from(this.byDatasource, ([datasourceId, subscriptions]) =>
          this.flushDatasource(datasourceId, subscriptions),
        ),
      );
    } finally {
      this.flushing = false;
    }
  }

  /**
   * Keeps subscriptions current: watched nodes stay in demand, project state
   * and datasource errors are re-checked, simulated values advance, and
   * snapshots are resent where needed.
   */
  async maintain(now = Date.now()): Promise<void> {
    if (this.maintaining) return;
    this.maintaining = true;
    try {
      const subscriptions = Array.from(this.clients.values(), (byId) => [
        ...byId.values(),
      ]).flat();
      if (!subscriptions.length) return;
      await this.checkProjects(subscriptions);
      if (now - this.lastMetadataCheck >= TAG_PUSH_METADATA_MS) {
        this.lastMetadataCheck = now;
        await this.checkMetadata(subscriptions);
      }
      await this.touchDemand(subscriptions, now);
      await this.pushErrors(subscriptions);
      for (const subscription of subscriptions) {
        if (subscription.closed) continue;
        if (subscription.needsResync && !this.congested(subscription)) {
          void this.resync(subscription);
        } else if (subscription.simulated.length) {
          this.deliver(subscription, this.simulate(subscription, now));
        } else if (
          !subscription.pending &&
          !subscription.needsResync &&
          now - subscription.lastSentAt >= TAG_PUSH_HEARTBEAT_MS
        ) {
          this.deliver(subscription, {});
        }
      }
    } catch (error) {
      this.logger.warn(
        `Tag push maintenance failed: ${(error as Error).message}`,
      );
    } finally {
      this.maintaining = false;
    }
  }

  private async flushDatasource(
    datasourceId: string,
    subscriptions: Set<Subscription>,
  ): Promise<void> {
    const cursor = this.cursors.get(datasourceId);
    if (!cursor) return;
    const result = await this.store.changesSince(datasourceId, cursor);
    if (this.cursors.get(datasourceId) !== cursor) return;
    this.cursors.set(datasourceId, result.cursor);
    if (result.gap) {
      for (const subscription of subscriptions) void this.resync(subscription);
      return;
    }
    if (!result.changes.size) return;
    for (const subscription of subscriptions) {
      if (subscription.blocked || subscription.closed) continue;
      const nodes = subscription.datasources.get(datasourceId);
      if (!nodes) continue;
      const values: Record<string, TagValueReading> = {};
      let count = 0;
      for (const [nodeId, value] of result.changes) {
        const tagIds = nodes.get(nodeId);
        if (!tagIds) continue;
        const reading = toReading(value, datasourceId);
        for (const tagId of tagIds) values[tagId] = reading;
        count += tagIds.length;
      }
      if (count) this.deliver(subscription, values);
    }
  }

  /** Sends changed values, or queues them while a snapshot is being built. */
  private deliver(
    subscription: Subscription,
    values: Record<string, TagValueReading>,
  ): void {
    if (subscription.closed) return;
    if (subscription.pending) {
      for (const [tagId, reading] of Object.entries(values))
        subscription.pending.set(tagId, reading);
      return;
    }
    if (subscription.needsResync) return;
    if (this.congested(subscription)) {
      // Too slow for every delta: skip them and send a full snapshot once
      // the client has caught up.
      subscription.needsResync = true;
      return;
    }
    this.send(subscription, {
      type: 'delta',
      id: subscription.id,
      timestamp: new Date().toISOString(),
      values,
    });
  }

  /** Sends a full snapshot; changes arriving meanwhile follow as a delta. */
  private async resync(subscription: Subscription): Promise<void> {
    if (subscription.closed) return;
    if (subscription.resyncing) {
      subscription.needsResync = true;
      return;
    }
    subscription.resyncing = true;
    subscription.needsResync = false;
    subscription.pending = new Map();
    try {
      await this.index(subscription);
      const snapshot = await this.tagValues.read(subscription.projectId, {
        tagIds: subscription.tagIds,
        mode: subscription.mode,
        consumer: subscription.consumer,
      });
      if (subscription.closed) return;
      subscription.errorsKey = errorsKey(snapshot.errors);
      this.send(subscription, {
        type: 'snapshot',
        id: subscription.id,
        timestamp: snapshot.timestamp,
        values: snapshot.values,
        errors: snapshot.errors,
      });
      const pending = subscription.pending;
      subscription.pending = null;
      if (pending.size) this.deliver(subscription, Object.fromEntries(pending));
    } catch (error) {
      subscription.pending = null;
      if (subscription.closed) return;
      const status = error instanceof HttpException ? error.getStatus() : 500;
      if (status === 404 || status === 403) {
        this.unsubscribe(subscription.client, subscription.id);
        subscription.client.send({
          type: 'error',
          id: subscription.id,
          code: status === 404 ? 'NOT_FOUND' : 'FORBIDDEN',
          message: (error as Error).message,
        });
        return;
      }
      // Transient (database, Redis): try again on the next maintenance.
      subscription.needsResync = true;
      this.logger.warn(
        `Tag value snapshot failed: ${(error as Error).message}`,
      );
    } finally {
      subscription.resyncing = false;
      if (
        subscription.needsResync &&
        !subscription.closed &&
        !this.congested(subscription)
      )
        void this.resync(subscription);
    }
  }

  /** Resolves the subscription's tags and starts following their datasources. */
  private async index(subscription: Subscription): Promise<void> {
    const [project, tags] = await Promise.all([
      this.prisma.project.findUnique({
        where: { id: subscription.projectId },
        select: { status: true },
      }),
      this.tagMetadata.resolve(subscription.projectId, subscription.tagIds),
    ]);
    if (subscription.closed) return;
    subscription.blocked =
      subscription.mode === 'live' && project
        ? connectionBlocked(subscription.consumer, project.status)
        : undefined;
    subscription.metadataKey = metadataKey(tags);
    const datasources = new Map<string, Map<string, string[]>>();
    const simulated: CachedTag[] = [];
    for (const tag of tags) {
      const type = tag.datasource.type.trim().toUpperCase();
      if (subscription.mode === 'simulator') {
        if (type === 'SIMULATOR') simulated.push(tag);
        continue;
      }
      if (!isLiveDatasourceType(type)) continue;
      const nodes = datasources.get(tag.datasourceId) ?? new Map();
      datasources.set(tag.datasourceId, nodes);
      const key = tagValueKey(tag);
      nodes.set(key, [...(nodes.get(key) ?? []), tag.id]);
    }
    this.unindex(subscription);
    subscription.datasources = datasources;
    subscription.simulated = simulated;
    for (const datasourceId of datasources.keys()) {
      // The cursor is taken before the snapshot is read, so no change written
      // in between is lost.
      if (!this.cursors.has(datasourceId))
        this.cursors.set(datasourceId, await this.store.cursor(datasourceId));
      if (subscription.closed) return;
      const subscriptions = this.byDatasource.get(datasourceId) ?? new Set();
      subscriptions.add(subscription);
      this.byDatasource.set(datasourceId, subscriptions);
    }
  }

  private unindex(subscription: Subscription): void {
    for (const datasourceId of subscription.datasources.keys()) {
      const subscriptions = this.byDatasource.get(datasourceId);
      subscriptions?.delete(subscription);
      if (subscriptions && !subscriptions.size) {
        this.byDatasource.delete(datasourceId);
        this.cursors.delete(datasourceId);
      }
    }
  }

  /** A project that started or stopped changes what a subscription may read. */
  private async checkProjects(subscriptions: Subscription[]): Promise<void> {
    const live = subscriptions.filter((s) => s.mode === 'live' && !s.closed);
    if (!live.length) return;
    const projects = await this.prisma.project.findMany({
      where: { id: { in: [...new Set(live.map((s) => s.projectId))] } },
      select: { id: true, status: true },
    });
    const status = new Map(projects.map((p) => [p.id, p.status]));
    for (const subscription of live) {
      const current = status.get(subscription.projectId);
      if (current === undefined) {
        void this.resync(subscription); // reports NOT_FOUND
        continue;
      }
      if (
        connectionBlocked(subscription.consumer, current) !==
        subscription.blocked
      )
        void this.resync(subscription);
    }
  }

  /** Tags that were edited (address, datasource) need a new snapshot. */
  private async checkMetadata(subscriptions: Subscription[]): Promise<void> {
    for (const subscription of subscriptions) {
      if (subscription.closed || subscription.resyncing) continue;
      const tags = await this.tagMetadata.resolve(
        subscription.projectId,
        subscription.tagIds,
      );
      if (metadataKey(tags) !== subscription.metadataKey)
        void this.resync(subscription);
    }
  }

  /** Watched nodes stay in demand, so the collector keeps monitoring them. */
  private async touchDemand(
    subscriptions: Subscription[],
    now: number,
  ): Promise<void> {
    const demand = new Map<string, Set<string>>();
    for (const subscription of subscriptions) {
      if (subscription.closed || subscription.blocked) continue;
      for (const [datasourceId, nodes] of subscription.datasources) {
        const nodeIds = demand.get(datasourceId) ?? new Set<string>();
        demand.set(datasourceId, nodeIds);
        for (const nodeId of nodes.keys()) nodeIds.add(nodeId);
      }
    }
    await Promise.all(
      Array.from(demand, ([datasourceId, nodeIds]) =>
        this.store.touch(datasourceId, [...nodeIds], now),
      ),
    );
  }

  /** Sends the datasource errors of a subscription when they changed. */
  private async pushErrors(subscriptions: Subscription[]): Promise<void> {
    const datasourceIds = new Set<string>();
    for (const subscription of subscriptions)
      for (const id of subscription.datasources.keys()) datasourceIds.add(id);
    const errors = await this.store.errors([...datasourceIds]);
    for (const subscription of subscriptions) {
      if (
        subscription.closed ||
        subscription.pending ||
        subscription.mode !== 'live'
      )
        continue;
      const current: DatasourceError[] = [];
      for (const datasourceId of subscription.datasources.keys()) {
        const message = subscription.blocked ?? errors.get(datasourceId);
        if (message) current.push({ datasourceId, message });
      }
      const key = errorsKey(current);
      if (key === subscription.errorsKey || this.congested(subscription))
        continue;
      subscription.errorsKey = key;
      this.send(subscription, {
        type: 'delta',
        id: subscription.id,
        timestamp: new Date().toISOString(),
        values: {},
        errors: current,
      });
    }
  }

  private simulate(
    subscription: Subscription,
    now: number,
  ): Record<string, TagValueReading> {
    const timestamp = new Date(now).toISOString();
    const values: Record<string, TagValueReading> = {};
    for (const tag of subscription.simulated) {
      values[tag.id] = {
        value: simulateTagValue(tag.dataType, tag.config, now),
        quality: 'GOOD',
        timestamp,
        datasourceId: tag.datasourceId,
      };
    }
    return values;
  }

  private send(subscription: Subscription, message: TagPushMessage): void {
    subscription.lastSentAt = Date.now();
    subscription.client.send(message);
  }

  private congested(subscription: Subscription): boolean {
    return subscription.client.bufferedAmount > TAG_WS_MAX_BUFFERED_BYTES;
  }
}

function toReading(
  value: StoredTagValue,
  datasourceId: string,
): TagValueReading {
  return {
    value: value.value,
    quality: value.quality,
    timestamp: value.timestamp,
    datasourceId,
  };
}

function errorsKey(errors: DatasourceError[]): string {
  return JSON.stringify(
    [...errors]
      .sort((a, b) => a.datasourceId.localeCompare(b.datasourceId))
      .map((error) => [error.datasourceId, error.message]),
  );
}

function metadataKey(tags: CachedTag[]): string {
  return tags
    .map(
      (tag) =>
        `${tag.id}|${tag.datasourceId}|${tagValueKey(tag)}|${tag.datasource.type}`,
    )
    .join('\n');
}
