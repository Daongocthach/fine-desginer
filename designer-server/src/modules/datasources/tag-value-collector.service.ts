import {
  HttpException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service';
import { ModbusClientService } from './modbus/modbus-client.service';
import {
  tryNormalizeModbusConfig,
  type ModbusConnectionConfig,
} from './modbus/modbus-config';
import { modbusErrorMessage } from './modbus/modbus-errors';
import { pollModbus, type ModbusPollState } from './modbus/modbus-poll';
import { MODBUS_TCP_TYPE } from './modbus/modbus.constants';
import { INTERNAL_TYPE } from './internal/internal-variable';
import { InternalVariableStore } from './internal/internal-variable-store.service';
import {
  OpcUaClientService,
  type OpcUaReadResult,
} from './opc-ua-client.service';
import type { OpcUaSubscription } from './opc-ua-subscription';
import { StoredTagValue, TagValueStore } from './tag-value-store.service';
import {
  OPC_UA_SUBSCRIPTION_RETRY_MS,
  TAG_CHANGE_FLUSH_MS,
  TAG_DEMAND_TTL_MS,
  TAG_ERROR_TTL_MS,
  TAG_LIVE_TTL_MS,
  TAG_POLL_INTERVAL_MS,
  TAG_POLL_LOCK_MS,
} from './tag-values.constants';

/** State of a datasource this instance reads (it holds the lease). */
interface Reader {
  /** Raw connection config; a change starts a new reader. */
  configKey: string;
  rawConfig: unknown;
  subscription?: OpcUaSubscription;
  /** No subscription is attempted before this time (epoch ms). */
  subscribeAfter: number;
  /** Last written value + quality per node, so polls only write changes. */
  written: Map<string, string>;
  /** Subscription changes not yet written. */
  pending: Map<string, StoredTagValue>;
  flushTimer?: NodeJS.Timeout;
  stopped: boolean;
  /** Modbus TCP only: normalized settings (null when invalid) and poll state. */
  modbus?: {
    config: ModbusConnectionConfig | null;
    lastPollAt: number;
    state: ModbusPollState;
  };
}

/**
 * Keeps every OPC UA node some client is watching current in the shared
 * TagValueStore. One API instance at a time holds a datasource's lease and
 * reads its PLC:
 *
 * - by default through an OPC UA subscription, so the PLC reports only changed
 *   values (every 250 ms) and is not read in full every interval;
 * - by polling once per interval when subscriptions are disabled or refused.
 *
 * Every change is written to the store, whose change log feeds WebSocket
 * clients. PLC load does not grow with the number of open screens, clients or
 * API instances, and nodes nobody watches are not monitored at all.
 */
@Injectable()
export class TagValueCollector implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TagValueCollector.name);
  private timer?: NodeJS.Timeout;
  private readonly subscriptionsEnabled: boolean;
  /** Cycles in progress, so a slow PLC is never read twice at once. */
  private readonly polls = new Map<string, Promise<void>>();
  private readonly readers = new Map<string, Reader>();
  /** Direct reads of missing values, shared by identical concurrent requests. */
  private readonly reads = new Map<
    string,
    Promise<Map<string, StoredTagValue>>
  >();
  /** Datasources whose last read failed, so only state changes are logged. */
  private readonly failing = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly opcUaClient: OpcUaClientService,
    private readonly store: TagValueStore,
    @Optional() config?: ConfigService,
    @Optional() private readonly modbusClient?: ModbusClientService,
    @Optional() private readonly variables?: InternalVariableStore,
  ) {
    this.subscriptionsEnabled =
      config?.get<boolean>('OPC_UA_SUBSCRIPTIONS_ENABLED') ?? true;
  }

  onModuleInit(): void {
    this.timer = setInterval(() => void this.tick(), TAG_POLL_INTERVAL_MS);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    await Promise.all(
      Array.from(this.readers.keys(), async (id) => {
        await this.stopReader(id);
        await this.store.releasePoll(id);
      }),
    );
  }

  /** One cycle over every datasource with watched nodes. */
  async tick(now = Date.now()): Promise<void> {
    const datasourceIds = await this.store.activeDatasources(
      now - TAG_DEMAND_TTL_MS,
    );
    const active = new Set(datasourceIds);
    for (const id of this.readers.keys())
      if (!active.has(id)) void this.stopReader(id);
    await Promise.all(datasourceIds.map((id) => this.poll(id, now)));
  }

  /**
   * Reads nodes that have no stored value yet, for a request that should not
   * wait for the next cycle (e.g. a screen that was just opened). The readings
   * are stored, and a failure is stored for other clients and rethrown.
   */
  readMissing(
    datasourceId: string,
    rawConfig: unknown,
    nodeIds: string[],
    type = 'OPC_UA',
  ): Promise<Map<string, StoredTagValue>> {
    const key = `${datasourceId}\n${nodeIds.join('\n')}`;
    const pending = this.reads.get(key);
    if (pending) return pending;
    const kind = type.trim().toUpperCase();
    const read = (
      kind === INTERNAL_TYPE
        ? this.readVariablesAndStore(datasourceId, nodeIds)
        : kind === MODBUS_TCP_TYPE
          ? this.readModbusAndStore(datasourceId, rawConfig, nodeIds)
          : this.readAndStore(datasourceId, rawConfig, nodeIds)
    ).finally(() => this.reads.delete(key));
    this.reads.set(key, read);
    return read;
  }

  private async poll(datasourceId: string, now: number): Promise<void> {
    // Every API instance runs this cycle; only the lease holder reads the PLC.
    // The lease is renewed even while a slow cycle is still running.
    const owner = await this.store.claimPoll(datasourceId, TAG_POLL_LOCK_MS);
    if (!owner) {
      await this.stopReader(datasourceId);
      return;
    }
    if (this.polls.has(datasourceId)) return;
    const cycle = this.cycle(datasourceId, now)
      .catch((error: Error) =>
        this.logger.warn(
          `Reading datasource ${datasourceId} failed: ${error.message}`,
        ),
      )
      .finally(() => this.polls.delete(datasourceId));
    this.polls.set(datasourceId, cycle);
    await cycle;
  }

  private async cycle(datasourceId: string, now: number): Promise<void> {
    const nodeIds = await this.store.demanded(
      datasourceId,
      now - TAG_DEMAND_TTL_MS,
    );
    if (!nodeIds.length) {
      await this.stopReader(datasourceId);
      return;
    }

    const datasource = await this.prisma.datasource.findUnique({
      where: { id: datasourceId },
      select: { type: true, config: true },
    });
    const type = datasource?.type.trim().toUpperCase();
    if (
      !datasource ||
      (type !== 'OPC_UA' && type !== MODBUS_TCP_TYPE && type !== INTERNAL_TYPE)
    ) {
      await this.stopReader(datasourceId);
      await this.store.clear(datasourceId);
      return;
    }

    const reader = await this.reader(datasourceId, datasource.config, now);
    if (type === INTERNAL_TYPE) {
      await this.variableCycle(datasourceId, reader, nodeIds);
      return;
    }
    if (type === MODBUS_TCP_TYPE) {
      await this.modbusCycle(datasourceId, reader, nodeIds, now);
      return;
    }
    // Nodes nobody watches any more must be written again when they return.
    const watched = new Set(nodeIds);
    for (const nodeId of reader.written.keys())
      if (!watched.has(nodeId)) reader.written.delete(nodeId);

    if (await this.syncSubscription(datasourceId, reader, nodeIds, now)) return;
    // A failed read is already stored for clients and logged.
    await this.pollOnce(datasourceId, reader, datasource.config, nodeIds).catch(
      () => undefined,
    );
  }

  /**
   * Polls the watched Modbus tags once per configured interval. The cycle is
   * guarded by `polls`, so a slow PLC is never polled twice at once; results
   * of a reader that was stopped meanwhile (config changed, deleted) are
   * dropped.
   */
  private async modbusCycle(
    datasourceId: string,
    reader: Reader,
    keys: string[],
    now: number,
  ): Promise<void> {
    if (!this.modbusClient) return;
    reader.modbus ??= {
      config: tryNormalizeModbusConfig(reader.rawConfig),
      lastPollAt: 0,
      state: { isolated: new Set(), lastGood: new Map() },
    };
    const modbus = reader.modbus;
    const interval = modbus.config?.pollIntervalMs ?? TAG_POLL_INTERVAL_MS;
    // The tick is 1 s; a little slack keeps a 1 s interval from skipping ticks.
    if (now - modbus.lastPollAt < interval - TAG_POLL_INTERVAL_MS / 2) return;
    modbus.lastPollAt = now;
    const watched = new Set(keys);
    for (const key of modbus.state.lastGood.keys())
      if (!watched.has(key)) modbus.state.lastGood.delete(key);

    let result;
    try {
      result = await pollModbus(
        this.modbusClient,
        modbus.config,
        keys,
        modbus.state,
      );
    } catch (error) {
      this.logger.warn(
        `Polling Modbus datasource ${datasourceId} failed: ${(error as Error).name}`,
      );
      return;
    }
    if (reader.stopped) return;
    const changed = new Map<string, StoredTagValue>();
    for (const [key, value] of result.values) {
      const current = signature(value);
      if (reader.written.get(key) === current) continue;
      reader.written.set(key, current);
      changed.set(key, value);
    }
    await this.store.write(datasourceId, changed);
    if (reader.stopped) return;
    if (result.error) {
      const message = modbusErrorMessage(result.error);
      await this.store.setError(
        datasourceId,
        message,
        Math.max(TAG_ERROR_TTL_MS, interval * 2),
      );
      if (!this.failing.has(datasourceId)) {
        this.failing.add(datasourceId);
        this.logger.warn(`Datasource ${datasourceId} read failed: ${message}`);
      }
      return;
    }
    // Values stay current until the next poll is due (plus its timeout).
    await this.store.markLive(
      datasourceId,
      Math.max(TAG_LIVE_TTL_MS, interval * 2 + (modbus.config?.timeoutMs ?? 0)),
    );
    this.recovered(datasourceId);
  }

  /**
   * Copies the watched internal variables into the store (null for variables
   * never written). Writes reach clients at once through TagWriteService; this
   * cycle covers values written on another instance and new watchers.
   */
  private async variableCycle(
    datasourceId: string,
    reader: Reader,
    keys: string[],
  ): Promise<void> {
    const values = await this.readVariables(datasourceId, keys);
    if (reader.stopped) return;
    const watched = new Set(keys);
    for (const key of reader.written.keys())
      if (!watched.has(key)) reader.written.delete(key);
    const changed = new Map<string, StoredTagValue>();
    for (const [key, value] of values) {
      const current = signature(value);
      if (reader.written.get(key) === current) continue;
      reader.written.set(key, current);
      changed.set(key, value);
    }
    await this.store.write(datasourceId, changed);
    await this.store.markLive(datasourceId, TAG_LIVE_TTL_MS);
  }

  private async readVariablesAndStore(
    datasourceId: string,
    keys: string[],
  ): Promise<Map<string, StoredTagValue>> {
    const values = await this.readVariables(datasourceId, keys);
    await this.store.write(datasourceId, values);
    return values;
  }

  /** Current value of every key; a variable never written reads as null. */
  private async readVariables(
    datasourceId: string,
    keys: string[],
  ): Promise<Map<string, StoredTagValue>> {
    const stored =
      (await this.variables?.read(datasourceId, keys)) ?? new Map();
    const now = Date.now();
    return new Map(
      keys.map((key): [string, StoredTagValue] => {
        const value = stored.get(key);
        return [
          key,
          value
            ? { ...value, readAt: now }
            : {
                value: null,
                quality: 'Good',
                timestamp: new Date(0).toISOString(),
                readAt: now,
              },
        ];
      }),
    );
  }

  private async readModbusAndStore(
    datasourceId: string,
    rawConfig: unknown,
    keys: string[],
  ): Promise<Map<string, StoredTagValue>> {
    if (!this.modbusClient) return new Map();
    const result = await pollModbus(
      this.modbusClient,
      tryNormalizeModbusConfig(rawConfig),
      keys,
    );
    await this.store.write(datasourceId, result.values);
    if (result.error) {
      const message = modbusErrorMessage(result.error);
      await this.store.setError(datasourceId, message, TAG_ERROR_TTL_MS);
    }
    return result.values;
  }

  /** Stops this instance's reader of a datasource whose settings changed or that was deleted. */
  async forget(datasourceId: string): Promise<void> {
    await this.stopReader(datasourceId);
  }

  /** Current reader of a datasource, new when there is none or its config changed. */
  private async reader(
    datasourceId: string,
    rawConfig: unknown,
    now: number,
  ): Promise<Reader> {
    const configKey = JSON.stringify(rawConfig ?? null);
    const current = this.readers.get(datasourceId);
    if (current?.configKey === configKey) return current;
    if (current) await this.stopReader(datasourceId);
    const reader: Reader = {
      configKey,
      rawConfig,
      subscribeAfter: this.subscriptionsEnabled ? now : Infinity,
      written: new Map(),
      pending: new Map(),
      stopped: false,
    };
    this.readers.set(datasourceId, reader);
    return reader;
  }

  /**
   * Keeps the datasource's subscription monitoring `nodeIds`. False when the
   * datasource has to be polled this cycle instead.
   */
  private async syncSubscription(
    datasourceId: string,
    reader: Reader,
    nodeIds: string[],
    now: number,
  ): Promise<boolean> {
    if (now < reader.subscribeAfter) return false;
    try {
      if (!reader.subscription || reader.subscription.closed) {
        const config = this.opcUaClient.parseConfig(reader.rawConfig);
        reader.subscription = await this.opcUaClient.subscribe(config, {
          onChanges: (readings) =>
            this.queueChanges(reader, datasourceId, readings),
          onClosed: (error) => {
            if (reader.stopped) return;
            reader.subscription = undefined;
            if (error)
              this.logger.warn(
                `OPC UA subscription of datasource ${datasourceId} ended: ${error.message}`,
              );
          },
        });
        if (reader.stopped) {
          await reader.subscription.close();
          return true;
        }
      }
      const refused = await reader.subscription.sync(nodeIds);
      if (refused.length)
        await this.store.write(datasourceId, this.stored(refused));
      await this.store.markLive(datasourceId, TAG_LIVE_TTL_MS);
      this.recovered(datasourceId);
      return true;
    } catch (error) {
      await reader.subscription?.close();
      reader.subscription = undefined;
      reader.subscribeAfter = now + OPC_UA_SUBSCRIPTION_RETRY_MS;
      this.logger.warn(
        `OPC UA subscription of datasource ${datasourceId} unavailable, polling instead: ${(error as Error).message}`,
      );
      return false;
    }
  }

  private queueChanges(
    reader: Reader,
    datasourceId: string,
    readings: OpcUaReadResult[],
  ): void {
    if (reader.stopped) return;
    const readAt = Date.now();
    for (const { nodeId, value, quality, timestamp } of readings)
      reader.pending.set(nodeId, { value, quality, timestamp, readAt });
    reader.flushTimer ??= setTimeout(() => {
      reader.flushTimer = undefined;
      void this.flush(reader, datasourceId);
    }, TAG_CHANGE_FLUSH_MS);
  }

  private async flush(reader: Reader, datasourceId: string): Promise<void> {
    if (reader.stopped || !reader.pending.size) return;
    const batch = reader.pending;
    reader.pending = new Map();
    for (const [nodeId, value] of batch)
      reader.written.set(nodeId, signature(value));
    await this.store.write(datasourceId, batch);
  }

  /** Reads every watched node and writes the ones that changed. */
  private async pollOnce(
    datasourceId: string,
    reader: Reader,
    rawConfig: unknown,
    nodeIds: string[],
  ): Promise<void> {
    const values = await this.readValues(datasourceId, rawConfig, nodeIds);
    const changed = new Map<string, StoredTagValue>();
    for (const [nodeId, value] of values) {
      const current = signature(value);
      if (reader.written.get(nodeId) === current) continue;
      reader.written.set(nodeId, current);
      changed.set(nodeId, value);
    }
    await this.store.write(datasourceId, changed);
    await this.store.markLive(datasourceId, TAG_LIVE_TTL_MS);
  }

  private async readAndStore(
    datasourceId: string,
    rawConfig: unknown,
    nodeIds: string[],
  ): Promise<Map<string, StoredTagValue>> {
    const values = await this.readValues(datasourceId, rawConfig, nodeIds);
    await this.store.write(datasourceId, values);
    return values;
  }

  private async readValues(
    datasourceId: string,
    rawConfig: unknown,
    nodeIds: string[],
  ): Promise<Map<string, StoredTagValue>> {
    try {
      const config = this.opcUaClient.parseConfig(rawConfig);
      const readings = await this.opcUaClient.read(config, nodeIds);
      this.recovered(datasourceId);
      return this.stored(readings);
    } catch (error) {
      const message =
        error instanceof HttpException ? error.message : 'OPC UA read failed';
      await this.store.setError(datasourceId, message, TAG_ERROR_TTL_MS);
      if (!this.failing.has(datasourceId)) {
        this.failing.add(datasourceId);
        this.logger.warn(`Datasource ${datasourceId} read failed: ${message}`);
      }
      throw error;
    }
  }

  private stored(readings: OpcUaReadResult[]): Map<string, StoredTagValue> {
    const readAt = Date.now();
    return new Map(
      readings.map(({ nodeId, value, quality, timestamp }) => [
        nodeId,
        { value, quality, timestamp, readAt },
      ]),
    );
  }

  private recovered(datasourceId: string): void {
    if (this.failing.delete(datasourceId))
      this.logger.log(`Datasource ${datasourceId} is readable again`);
  }

  /** Ends this instance's reading of a datasource (lease lost, nobody watches, config changed). */
  private async stopReader(datasourceId: string): Promise<void> {
    const reader = this.readers.get(datasourceId);
    if (!reader) return;
    this.readers.delete(datasourceId);
    reader.stopped = true;
    clearTimeout(reader.flushTimer);
    const subscription = reader.subscription;
    reader.subscription = undefined;
    await subscription?.close();
  }
}

/** What a poll compares: value and quality, not the (per-read) timestamp. */
function signature(value: StoredTagValue): string {
  return JSON.stringify([value.value, value.quality]);
}
