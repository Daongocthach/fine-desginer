import { BadRequestException, HttpException } from '@nestjs/common';
import type {
  OpcUaClientService,
  OpcUaReadResult,
} from '../opc-ua-client.service';
import type { OpcUaSubscription } from '../opc-ua-subscription';
import type { StoredTagValue } from '../tag-value-store.service';
import {
  OPC_UA_SUBSCRIPTION_RETRY_MS,
  TAG_ERROR_TTL_MS,
  TAG_LIVE_TTL_MS,
} from '../tag-values.constants';
import type {
  ConnectionTestResult,
  DatasourceDriver,
  DatasourceReader,
  DriverDatasource,
  DriverTag,
  DriverWriteValue,
} from './datasource-driver';
import { urlEndpointKey } from './endpoint-key';
import type { ReaderState } from './reader-state';

export const OPC_UA_TYPE = 'OPC_UA';

/** OPC UA client: subscriptions (or polling), node writes. */
export class OpcUaDriver implements DatasourceDriver {
  readonly id = 'opcua';
  readonly types = [OPC_UA_TYPE];
  readonly live = true;
  readonly configHasSecrets = true;

  constructor(
    private readonly client?: OpcUaClientService,
    private readonly subscriptionsEnabled = true,
  ) {}

  /** Stored as given; the client validates it when connecting. */
  normalizeConfig(
    _type: string,
    config: Record<string, unknown>,
  ): Record<string, unknown> {
    return config;
  }

  endpointKey(_type: string, config: unknown): string | null {
    return urlEndpointKey(config);
  }

  async test(datasource: DriverDatasource): Promise<ConnectionTestResult> {
    const base = {
      datasourceId: datasource.id,
      name: datasource.name,
      type: OPC_UA_TYPE,
      supported: true,
      tagCount: datasource._count.tags,
      checkedAt: new Date().toISOString(),
    };
    try {
      if (!this.client) throw new Error('OPC UA is not available');
      const config = this.client.parseConfig(datasource.config);
      await this.client.testConnection(config);
      return {
        ...base,
        connected: true,
        status: 'CONNECTED',
        message: `Connected to ${config.endpoint}`,
      };
    } catch {
      return {
        ...base,
        connected: false,
        status: 'ERROR',
        message: 'OPC UA connection failed',
      };
    }
  }

  async release(config: unknown): Promise<void> {
    await this.client?.release(config);
  }

  write(tag: DriverTag, value: DriverWriteValue): Promise<string> {
    if (!this.client)
      return Promise.reject(
        new BadRequestException('OPC UA writes are not available'),
      );
    return this.client.write(
      this.client.parseConfig(tag.datasource.config),
      tag.address,
      value,
    );
  }

  createReader(state: ReaderState): DatasourceReader | undefined {
    return this.client
      ? new OpcUaReader(this.client, state, this.subscriptionsEnabled)
      : undefined;
  }
}

/**
 * Keeps watched nodes current: by default through an OPC UA subscription, so
 * the PLC reports only changed values; by polling once per cycle when
 * subscriptions are disabled or refused (retried later).
 */
class OpcUaReader implements DatasourceReader {
  private subscription?: OpcUaSubscription;
  /** No subscription is attempted before this time (epoch ms). */
  private subscribeAfter: number;

  constructor(
    private readonly client: OpcUaClientService,
    private readonly state: ReaderState,
    subscriptionsEnabled: boolean,
  ) {
    this.subscribeAfter = subscriptionsEnabled ? 0 : Infinity;
  }

  async cycle(nodeIds: string[], now: number): Promise<void> {
    this.state.forgetUnwatched(nodeIds);
    if (await this.syncSubscription(nodeIds, now)) return;
    // A failed read is already stored for clients and logged.
    try {
      await this.state.writeChanged(await this.readValues(nodeIds));
      await this.state.store.markLive(this.state.datasourceId, TAG_LIVE_TTL_MS);
    } catch {
      return;
    }
  }

  async readMissing(nodeIds: string[]): Promise<Map<string, StoredTagValue>> {
    const values = await this.readValues(nodeIds);
    await this.state.store.write(this.state.datasourceId, values);
    return values;
  }

  async stop(): Promise<void> {
    const subscription = this.subscription;
    this.subscription = undefined;
    await subscription?.close();
  }

  /**
   * Keeps the subscription monitoring `nodeIds`. False when the datasource
   * has to be polled this cycle instead.
   */
  private async syncSubscription(
    nodeIds: string[],
    now: number,
  ): Promise<boolean> {
    const { state } = this;
    if (now < this.subscribeAfter) return false;
    try {
      if (!this.subscription || this.subscription.closed) {
        const config = this.client.parseConfig(state.rawConfig);
        this.subscription = await this.client.subscribe(config, {
          onChanges: (readings) => {
            if (!state.stopped) state.queue(stored(readings));
          },
          onClosed: (error) => {
            if (state.stopped) return;
            this.subscription = undefined;
            if (error)
              state.logger.warn(
                `OPC UA subscription of datasource ${state.datasourceId} ended: ${error.message}`,
              );
          },
        });
        if (state.stopped) {
          await this.subscription.close();
          return true;
        }
      }
      const refused = await this.subscription.sync(nodeIds);
      if (refused.length)
        await state.store.write(state.datasourceId, stored(refused));
      await state.store.markLive(state.datasourceId, TAG_LIVE_TTL_MS);
      state.recovered();
      return true;
    } catch (error) {
      await this.subscription?.close();
      this.subscription = undefined;
      this.subscribeAfter = now + OPC_UA_SUBSCRIPTION_RETRY_MS;
      state.logger.warn(
        `OPC UA subscription of datasource ${state.datasourceId} unavailable, polling instead: ${(error as Error).message}`,
      );
      return false;
    }
  }

  private async readValues(
    nodeIds: string[],
  ): Promise<Map<string, StoredTagValue>> {
    try {
      const config = this.client.parseConfig(this.state.rawConfig);
      const readings = await this.client.read(config, nodeIds);
      this.state.recovered();
      return stored(readings);
    } catch (error) {
      const message =
        error instanceof HttpException ? error.message : 'OPC UA read failed';
      await this.state.failed(message, TAG_ERROR_TTL_MS);
      throw error;
    }
  }
}

function stored(readings: OpcUaReadResult[]): Map<string, StoredTagValue> {
  const readAt = Date.now();
  return new Map(
    readings.map(({ nodeId, value, quality, timestamp }) => [
      nodeId,
      { value, quality, timestamp, readAt },
    ]),
  );
}
