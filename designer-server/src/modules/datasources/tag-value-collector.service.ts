import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service';
import type { DatasourceReader } from './drivers/datasource-driver';
import { DatasourceDrivers } from './drivers/datasource-drivers';
import { OPC_UA_TYPE } from './drivers/opc-ua.driver';
import { ReaderState, type ReaderStats } from './drivers/reader-state';
import { InternalVariableStore } from './internal/internal-variable-store.service';
import { ModbusClientService } from './modbus/modbus-client.service';
import { MqttClientService } from './mqtt/mqtt-client.service';
import { OpcUaClientService } from './opc-ua-client.service';
import { StoredTagValue, TagValueStore } from './tag-value-store.service';
import {
  DATASOURCE_SETTINGS_TTL_MS,
  TAG_DEMAND_TTL_MS,
  TAG_POLL_INTERVAL_MS,
} from './tag-values.constants';

/** A datasource this server reads. */
/** Reader types that need the projectId of their datasource. */
const PROJECT_READERS = new Set(['DATABASE_QUERY', 'HTTP_API']);

interface Reader {
  /** Type and raw connection config; a change starts a new reader. */
  configKey: string;
  state: ReaderState;
  reader: DatasourceReader;
}

/**
 * Keeps every value some client is watching current in the TagValueStore,
 * reading each device once. How a datasource is read (OPC UA subscription,
 * Modbus polling, MQTT topics, internal variables) is up to its protocol
 * driver; see drivers/.
 *
 * Every change is written to the store, whose change log feeds WebSocket
 * clients. Device load does not grow with the number of open screens or
 * clients, and values nobody watches are not read at all.
 */
@Injectable()
export class TagValueCollector implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TagValueCollector.name);
  private timer?: NodeJS.Timeout;
  private readonly drivers: DatasourceDrivers;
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
  /** Connection settings read from the database, so a cycle needs no query. */
  private readonly settings = new Map<
    string,
    { type: string; config: unknown; loadedAt: number }
  >();

  constructor(
    private readonly prisma: PrismaService,
    opcUaClient: OpcUaClientService,
    private readonly store: TagValueStore,
    @Optional() config?: ConfigService,
    @Optional() modbusClient?: ModbusClientService,
    @Optional() variables?: InternalVariableStore,
    @Optional() mqttClient?: MqttClientService,
    @Optional() drivers?: DatasourceDrivers,
  ) {
    this.drivers =
      drivers ??
      new DatasourceDrivers({
        opcUa: opcUaClient,
        opcUaSubscriptions:
          config?.get<boolean>('OPC_UA_SUBSCRIPTIONS_ENABLED') ?? true,
        modbus: modbusClient,
        mqtt: mqttClient,
        variables,
      });
  }

  onModuleInit(): void {
    this.timer = setInterval(() => void this.tick(), TAG_POLL_INTERVAL_MS);
    this.timer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.timer);
    await Promise.all(
      Array.from(this.readers.keys(), (id) => this.stopReader(id)),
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
    for (const id of this.settings.keys())
      if (!active.has(id)) this.settings.delete(id);
    await Promise.all(datasourceIds.map((id) => this.poll(id, now)));
  }

  /**
   * Reads values that have no stored value yet, for a request that should not
   * wait for the next cycle (e.g. a screen that was just opened). The readings
   * are stored, and a failure is stored for other clients and rethrown.
   */
  readMissing(
    datasourceId: string,
    rawConfig: unknown,
    keys: string[],
    type = OPC_UA_TYPE,
  ): Promise<Map<string, StoredTagValue>> {
    const key = `${datasourceId}\n${keys.join('\n')}`;
    const pending = this.reads.get(key);
    if (pending) return pending;
    const read = this.reader(datasourceId, type, rawConfig)
      .then((reader) => (reader ? reader.reader.readMissing(keys) : new Map()))
      .finally(() => this.reads.delete(key));
    this.reads.set(key, read);
    return read;
  }

  /** Reader health of the given datasources that are being read. */
  readerStats(datasourceIds: readonly string[]): Map<string, ReaderStats> {
    const stats = new Map<string, ReaderStats>();
    for (const id of datasourceIds) {
      const entry = this.readers.get(id);
      if (entry) stats.set(id, { ...entry.state.stats });
    }
    return stats;
  }

  /** Stops the reader of a datasource whose settings changed or that was deleted. */
  async forget(datasourceId: string): Promise<void> {
    this.settings.delete(datasourceId);
    await this.stopReader(datasourceId);
  }

  private async poll(datasourceId: string, now: number): Promise<void> {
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
    const keys = await this.store.demanded(
      datasourceId,
      now - TAG_DEMAND_TTL_MS,
    );
    if (!keys.length) {
      await this.stopReader(datasourceId);
      return;
    }

    const datasource = await this.datasourceSettings(datasourceId, now);
    const reader =
      datasource &&
      (await this.reader(datasourceId, datasource.type, datasource.config));
    if (!reader) {
      await this.stopReader(datasourceId);
      await this.store.clear(datasourceId);
      return;
    }
    const started = Date.now();
    await reader.reader.cycle(keys, now);
    const { stats } = reader.state;
    stats.watched = keys.length;
    stats.lastCycleAt = new Date(started).toISOString();
    stats.lastCycleMs = Date.now() - started;
  }

  /**
   * Type and config of a datasource (null when deleted), from the database at
   * most every DATASOURCE_SETTINGS_TTL_MS. Settings saved through
   * DatasourcesService call forget(), so they apply at the next cycle.
   */
  private async datasourceSettings(
    datasourceId: string,
    now: number,
  ): Promise<{ type: string; config: unknown } | null> {
    const cached = this.settings.get(datasourceId);
    if (cached && now - cached.loadedAt < DATASOURCE_SETTINGS_TTL_MS)
      return cached;
    const row = await this.prisma.datasource.findUnique({
      where: { id: datasourceId },
      select: { type: true, config: true },
    });
    const entry = row
      ? { type: row.type, config: row.config, loadedAt: now }
      : null;
    if (entry) this.settings.set(datasourceId, entry);
    else this.settings.delete(datasourceId);
    return entry;
  }

  /**
   * Current reader of a datasource, new when there is none or its type or
   * config changed; undefined when its protocol is not collected.
   */
  private async reader(
    datasourceId: string,
    rawType: string,
    rawConfig: unknown,
  ): Promise<Reader | undefined> {
    const type = rawType.trim().toUpperCase();
    const configKey = JSON.stringify([type, rawConfig ?? null]);
    const current = this.readers.get(datasourceId);
    if (current?.configKey === configKey) return current;
    if (current) {
      await this.stopReader(datasourceId);
      // Another caller may have started the new reader meanwhile.
      const started = this.readers.get(datasourceId);
      if (started?.configKey === configKey) return started;
    }
    // DATABASE_QUERY needs the project for its connection, HTTP_API for its
    // bearer token (an internal variable of the project).
    const project = PROJECT_READERS.has(type)
      ? await this.prisma.datasource.findUnique({
          where: { id: datasourceId },
          select: { projectId: true },
        })
      : null;
    const raced = this.readers.get(datasourceId);
    if (raced?.configKey === configKey) return raced;
    const state = new ReaderState(
      datasourceId,
      type,
      rawConfig,
      {
        store: this.store,
        logger: this.logger,
        failing: this.failing,
      },
      project?.projectId,
    );
    const reader = this.drivers.for(type)?.createReader?.(state);
    if (!reader) return undefined;
    const entry: Reader = { configKey, state, reader };
    this.readers.set(datasourceId, entry);
    return entry;
  }

  /** Ends the reading of a datasource (nobody watches, config changed). */
  private async stopReader(datasourceId: string): Promise<void> {
    const entry = this.readers.get(datasourceId);
    if (!entry) return;
    this.readers.delete(datasourceId);
    entry.state.stop();
    await entry.reader.stop();
  }
}
