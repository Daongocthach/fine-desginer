import {
  HttpException,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { OpcUaClientService } from './opc-ua-client.service';
import { StoredTagValue, TagValueStore } from './tag-value-store.service';
import {
  TAG_DEMAND_TTL_MS,
  TAG_ERROR_TTL_MS,
  TAG_POLL_INTERVAL_MS,
  TAG_POLL_LOCK_MS,
} from './tag-values.constants';

/**
 * Once per interval, reads every OPC UA node that some client is watching and
 * stores the readings in the shared TagValueStore. Clients are served from the
 * store, so PLC load no longer grows with the number of open screens, clients
 * or API instances, and nodes nobody watches are not read at all.
 */
@Injectable()
export class TagValueCollector implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TagValueCollector.name);
  private timer?: NodeJS.Timeout;
  /** Polls in progress, so a slow PLC is never polled twice at once. */
  private readonly polls = new Map<string, Promise<void>>();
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
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.tick(), TAG_POLL_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /** One polling cycle over every datasource with watched nodes. */
  async tick(now = Date.now()): Promise<void> {
    const datasourceIds = await this.store.activeDatasources(
      now - TAG_DEMAND_TTL_MS,
    );
    await Promise.all(datasourceIds.map((id) => this.poll(id, now)));
  }

  /**
   * Reads nodes that have no stored value yet, for a request that should not
   * wait for the next poll (e.g. a screen that was just opened). The readings
   * are stored, and a failure is stored for other clients and rethrown.
   */
  readMissing(
    datasourceId: string,
    rawConfig: unknown,
    nodeIds: string[],
  ): Promise<Map<string, StoredTagValue>> {
    const key = `${datasourceId}\n${nodeIds.join('\n')}`;
    const pending = this.reads.get(key);
    if (pending) return pending;
    const read = this.readAndStore(datasourceId, rawConfig, nodeIds).finally(
      () => this.reads.delete(key),
    );
    this.reads.set(key, read);
    return read;
  }

  private poll(datasourceId: string, now: number): Promise<void> {
    const running = this.polls.get(datasourceId);
    if (running) return running;
    const poll = this.pollOnce(datasourceId, now)
      .catch((error: Error) =>
        this.logger.warn(
          `Polling datasource ${datasourceId} failed: ${error.message}`,
        ),
      )
      .finally(() => this.polls.delete(datasourceId));
    this.polls.set(datasourceId, poll);
    return poll;
  }

  private async pollOnce(datasourceId: string, now: number): Promise<void> {
    // Every API instance runs this cycle; only the claim holder reads the PLC.
    const claimed = await this.store.claimPoll(datasourceId, TAG_POLL_LOCK_MS);
    if (!claimed) return;
    const started = Date.now();
    try {
      await this.pollClaimed(datasourceId, now);
    } finally {
      await this.store.finishPoll(
        datasourceId,
        TAG_POLL_INTERVAL_MS - 50 - (Date.now() - started),
      );
    }
  }

  private async pollClaimed(datasourceId: string, now: number): Promise<void> {
    const nodeIds = await this.store.demanded(
      datasourceId,
      now - TAG_DEMAND_TTL_MS,
    );
    if (!nodeIds.length) return;

    const datasource = await this.prisma.datasource.findUnique({
      where: { id: datasourceId },
      select: { type: true, config: true },
    });
    if (!datasource || datasource.type.trim().toUpperCase() !== 'OPC_UA') {
      await this.store.clear(datasourceId);
      return;
    }
    // A failed read is already stored for clients and logged.
    await this.readAndStore(datasourceId, datasource.config, nodeIds).catch(
      () => undefined,
    );
  }

  private async readAndStore(
    datasourceId: string,
    rawConfig: unknown,
    nodeIds: string[],
  ): Promise<Map<string, StoredTagValue>> {
    try {
      const config = this.opcUaClient.parseConfig(rawConfig);
      const readings = await this.opcUaClient.read(config, nodeIds);
      const readAt = Date.now();
      const values = new Map<string, StoredTagValue>(
        readings.map(({ nodeId, value, quality, timestamp }) => [
          nodeId,
          { value, quality, timestamp, readAt },
        ]),
      );
      await this.store.write(datasourceId, values);
      if (this.failing.delete(datasourceId))
        this.logger.log(`Datasource ${datasourceId} is readable again`);
      return values;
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
}
