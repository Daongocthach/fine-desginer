import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import {
  MqttHostNotAllowedError,
  type MqttClientService,
  type MqttSession,
} from '../mqtt/mqtt-client.service';
import {
  MqttConfigError,
  normalizeMqttConfig,
  tryNormalizeMqttConfig,
} from '../mqtt/mqtt-config';
import {
  decodeMqttMessage,
  encodeMqttWrite,
  MqttValueError,
} from '../mqtt/mqtt-payload';
import {
  mqttPointOf,
  MqttTagError,
  mqttValueKey,
  normalizeMqttTag,
  parseMqttValueKey,
  type MqttPoint,
} from '../mqtt/mqtt-tag';
import { MQTT_QUALITY, MQTT_TYPE } from '../mqtt/mqtt.constants';
import type { StoredTagValue } from '../tag-value-store.service';
import {
  TAG_CHANGE_FLUSH_MS,
  TAG_ERROR_TTL_MS,
  TAG_LIVE_TTL_MS,
} from '../tag-values.constants';
import type {
  ConnectionTestResult,
  DatasourceDriver,
  DatasourceReader,
  DriverConnectionStats,
  DriverDatasource,
  DriverTag,
  DriverTagInput,
  DriverWriteValue,
  NormalizedTag,
} from './datasource-driver';
import { urlEndpointKey } from './endpoint-key';
import type { ReaderState } from './reader-state';

/** MQTT broker: subscribed topics, publishes for writes. */
export class MqttDriver implements DatasourceDriver {
  readonly id = 'mqtt';
  readonly types = [MQTT_TYPE];
  readonly live = true;
  readonly configHasSecrets = true;

  constructor(private readonly client?: MqttClientService) {}

  /** Broker URL, QoS and credentials, validated once secrets are merged back. */
  normalizeConfig(
    _type: string,
    config: Record<string, unknown>,
  ): Record<string, unknown> {
    try {
      return { ...normalizeMqttConfig(config) };
    } catch (error) {
      if (error instanceof MqttConfigError)
        throw new BadRequestException({
          message: error.message,
          code: 'MQTT_CONFIG_INVALID',
          field: error.field,
        });
      throw error;
    }
  }

  endpointKey(_type: string, config: unknown): string | null {
    return urlEndpointKey(config);
  }

  async test(datasource: DriverDatasource): Promise<ConnectionTestResult> {
    const base = {
      datasourceId: datasource.id,
      name: datasource.name,
      type: MQTT_TYPE,
      supported: !!this.client,
      tagCount: datasource._count.tags,
      checkedAt: new Date().toISOString(),
    };
    if (!this.client)
      return {
        ...base,
        connected: false,
        status: 'UNSUPPORTED',
        message: 'MQTT is not available',
      };
    let config;
    try {
      config = normalizeMqttConfig(datasource.config);
    } catch (error) {
      return {
        ...base,
        connected: false,
        status: 'ERROR',
        message: (error as Error).message,
      };
    }
    const result = await this.client.test(config);
    return {
      ...base,
      connected: result.connected,
      status: result.connected ? 'CONNECTED' : 'ERROR',
      latencyMs: result.latencyMs,
      message: result.connected
        ? `Connected to ${config.endpoint}`
        : (result.error ?? 'MQTT connection failed'),
    };
  }

  /** Closes the write connection; sessions belong to readers, which the collector stops. */
  async release(config: unknown): Promise<void> {
    await this.client?.release(config);
  }

  normalizeTag(tag: DriverTagInput, index?: number): NormalizedTag {
    try {
      return { ...normalizeMqttTag(tag) };
    } catch (error) {
      if (error instanceof MqttTagError)
        throw new BadRequestException({
          message:
            index === undefined
              ? error.message
              : `Tag ${index + 1}: ${error.message}`,
          code: 'MQTT_TAG_INVALID',
          field: error.field,
          index,
        });
      throw error;
    }
  }

  /** Type, JSON path and topic; an invalid tag gets a key reported as a configuration error. */
  valueKey(tag: {
    id: string;
    address: string;
    dataType: string;
    config: unknown;
  }): string {
    try {
      return mqttValueKey(mqttPointOf(tag));
    } catch {
      return `mq|invalid|${tag.id}`;
    }
  }

  stats(_type: string, config: unknown): DriverConnectionStats | undefined {
    const normalized = tryNormalizeMqttConfig(config);
    return normalized ? this.client?.stats(normalized) : undefined;
  }

  /**
   * Publishes the value to the tag's write topic (its topic when none is
   * set). Returns "Good" once the broker accepted it; an unreachable broker
   * is a 502.
   */
  async write(tag: DriverTag, value: DriverWriteValue): Promise<string> {
    if (!this.client)
      throw new BadRequestException('MQTT writes are not available');
    let config: ReturnType<typeof normalizeMqttConfig>;
    let point: ReturnType<typeof mqttPointOf>;
    let payload: string;
    try {
      config = normalizeMqttConfig(tag.datasource.config);
      point = mqttPointOf(tag);
      payload = encodeMqttWrite(value, point.dataType, point.jsonPath);
    } catch (error) {
      if (
        error instanceof MqttConfigError ||
        error instanceof MqttTagError ||
        error instanceof MqttValueError
      )
        throw new BadRequestException(error.message);
      throw error;
    }
    try {
      await this.client.publish(
        config,
        point.writeTopic ?? point.topic,
        payload,
        { retain: point.retain },
      );
      return 'Good';
    } catch (error) {
      if (error instanceof MqttHostNotAllowedError)
        throw new ForbiddenException({
          message: error.message,
          code: 'HOST_NOT_ALLOWED',
        });
      throw new BadGatewayException({
        message: (error as Error).message,
        code: 'MQTT_PUBLISH_FAILED',
      });
    }
  }

  createReader(state: ReaderState): DatasourceReader | undefined {
    return this.client ? new MqttReader(this.client, state) : undefined;
  }
}

/**
 * Keeps the watched topics subscribed. Messages are pushed by the broker; the
 * last one per topic is kept and decoded at most once per flush interval, so
 * a chatty topic costs one decode per interval, not one per message. A tag
 * that starts being watched gets the last message of its topic at once
 * (retained messages arrive on subscribe).
 */
class MqttReader implements DatasourceReader {
  private session?: MqttSession;
  private opened = false;
  private connected = false;
  private error?: string;
  /** Watched value keys per subscribed topic. */
  private keysByTopic = new Map<string, string[]>();
  private readonly last = new Map<
    string,
    { payload: Buffer; timestamp: string }
  >();
  /** Topics with a message not yet decoded. */
  private readonly dirty = new Set<string>();
  private flushTimer?: NodeJS.Timeout;

  constructor(
    private readonly client: MqttClientService,
    private readonly state: ReaderState,
  ) {}

  async cycle(keys: string[]): Promise<void> {
    const { state } = this;
    if (!this.opened) this.open();

    const keysByTopic = new Map<string, string[]>();
    const invalid: string[] = [];
    for (const key of keys) {
      const point = parseMqttValueKey(key);
      if (!point) {
        invalid.push(key);
        continue;
      }
      keysByTopic.set(point.topic, [
        ...(keysByTopic.get(point.topic) ?? []),
        key,
      ]);
    }
    state.forgetUnwatched(keys);
    for (const topic of this.last.keys())
      if (!keysByTopic.has(topic)) this.last.delete(topic);
    // Keys watched since the last cycle get the topic's last message.
    const added = keys.filter((key) => !state.written.has(key));
    this.keysByTopic = keysByTopic;
    this.session?.sync(keysByTopic.keys());

    const now = Date.now();
    const initial = this.decode(added);
    for (const key of invalid)
      if (!state.written.has(key))
        initial.set(key, {
          value: null,
          quality: MQTT_QUALITY.configError,
          timestamp: new Date(now).toISOString(),
          readAt: now,
        });
    state.queue(initial);

    if (this.connected) {
      await state.store.markLive(state.datasourceId, TAG_LIVE_TTL_MS);
      state.recovered();
      return;
    }
    await state.failed(
      this.error ?? 'Connecting to the MQTT broker',
      TAG_ERROR_TTL_MS,
      !!this.error,
    );
  }

  /** Last received values of a screen that was just opened. */
  async readMissing(keys: string[]): Promise<Map<string, StoredTagValue>> {
    const values = this.decode(keys);
    await this.state.store.write(this.state.datasourceId, values);
    return values;
  }

  async stop(): Promise<void> {
    clearTimeout(this.flushTimer);
    this.flushTimer = undefined;
    await this.session?.close();
  }

  private open(): void {
    const { state } = this;
    this.opened = true;
    const config = tryNormalizeMqttConfig(state.rawConfig);
    if (!config) {
      this.error = 'MQTT connection settings are invalid';
      return;
    }
    try {
      this.session = this.client.open(config, {
        onMessage: (topic, payload) => {
          if (state.stopped) return;
          this.last.set(topic, {
            payload,
            timestamp: new Date().toISOString(),
          });
          if (!this.keysByTopic.has(topic)) return;
          this.dirty.add(topic);
          this.flushTimer ??= setTimeout(
            () => void this.flush(),
            TAG_CHANGE_FLUSH_MS,
          );
        },
        onStatus: (connected, error) => {
          this.connected = connected;
          this.error = connected ? undefined : (error ?? this.error);
        },
      });
    } catch (error) {
      if (!(error instanceof MqttHostNotAllowedError)) throw error;
      this.error = error.message;
    }
  }

  /** Decodes the topics that received messages since the last flush. */
  private async flush(): Promise<void> {
    this.flushTimer = undefined;
    const keys = [...this.dirty].flatMap(
      (topic) => this.keysByTopic.get(topic) ?? [],
    );
    this.dirty.clear();
    await this.state.push(this.decode(keys));
  }

  /** Values of the keys whose topic has a message; others are left out. */
  private decode(keys: string[]): Map<string, StoredTagValue> {
    const byTopic = new Map<string, { key: string; point: MqttPoint }[]>();
    for (const key of keys) {
      const point = parseMqttValueKey(key);
      if (!point || !this.last.has(point.topic)) continue;
      byTopic.set(point.topic, [
        ...(byTopic.get(point.topic) ?? []),
        { key, point },
      ]);
    }
    const values = new Map<string, StoredTagValue>();
    const readAt = Date.now();
    for (const [topic, points] of byTopic) {
      const message = this.last.get(topic);
      if (!message) continue;
      const decoded = decodeMqttMessage(
        message.payload,
        points.map(({ point }) => point),
      );
      points.forEach(({ key }, index) =>
        values.set(key, {
          ...decoded[index],
          timestamp: message.timestamp,
          readAt,
        }),
      );
    }
    return values;
  }
}
