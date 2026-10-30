import { Injectable, OnModuleDestroy, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { connect, type IClientOptions, type MqttClient } from 'mqtt';
import {
  tryNormalizeMqttConfig,
  type MqttConnectionConfig,
} from './mqtt-config';
import {
  MQTT_CLOSE_TIMEOUT_MS,
  MQTT_KEEPALIVE_S,
  MQTT_PUBLISHER_IDLE_MS,
  MQTT_RECONNECT_MAX_MS,
  MQTT_RECONNECT_MS,
} from './mqtt.constants';

export interface MqttSessionHandlers {
  onMessage: (topic: string, payload: Buffer) => void;
  /** Connected, or disconnected with the reason. */
  onStatus: (connected: boolean, error?: string) => void;
}

/** The broker host is not in MQTT_ALLOWED_HOSTS. */
export class MqttHostNotAllowedError extends Error {
  constructor() {
    super('MQTT broker host is not allowed (MQTT_ALLOWED_HOSTS)');
    this.name = 'MqttHostNotAllowedError';
  }
}

/** Health of the connections to one broker config. */
export interface MqttConnectionStats {
  connected: boolean;
  /** Reconnect attempts since the session was last connected. */
  failures: number;
  lastError?: string;
}

/** Pause before reconnect attempt `attempt` (1-based): doubling, capped, jittered. */
export function mqttReconnectDelay(
  attempt: number,
  random = Math.random,
): number {
  const delay = Math.min(
    MQTT_RECONNECT_MAX_MS,
    MQTT_RECONNECT_MS * 2 ** Math.max(0, attempt - 1),
  );
  // Clients that lost the same broker do not all come back at once.
  return Math.round(delay * (0.5 + random() * 0.5));
}

/** Identity of a broker config: sessions and publishers are shared by it. */
function configKey(config: MqttConnectionConfig): string {
  return JSON.stringify(config);
}

export interface MqttTestResult {
  connected: boolean;
  latencyMs?: number;
  error?: string;
}

/** Message of a client error without credentials or payloads. */
function errorMessage(error: unknown): string {
  const code = (error as { code?: unknown })?.code;
  if (code === 4 || code === 5)
    return 'Broker refused the user name or password';
  if (typeof code === 'string' && /^E[A-Z]+/.test(code)) {
    if (code === 'ECONNREFUSED') return 'Broker refused the connection';
    if (code === 'ENOTFOUND' || code === 'EAI_AGAIN')
      return 'Broker host was not found';
    if (code === 'ETIMEDOUT') return 'Broker did not answer in time';
    return `Broker connection failed (${code})`;
  }
  const message = (error as Error)?.message;
  return message
    ? `Broker connection failed: ${message}`
    : 'Broker connection failed';
}

/**
 * A connection that keeps a set of topics subscribed and reports their
 * messages. It reconnects by itself and subscribes again after a reconnect.
 */
export class MqttSession {
  private readonly topics = new Set<string>();
  private closed = false;
  /** Reconnect attempts since the last successful connect. */
  failures = 0;
  lastError?: string;

  constructor(
    readonly client: MqttClient,
    private readonly qos: 0 | 1,
    private readonly onClose: () => void = () => undefined,
  ) {}

  get connected(): boolean {
    return !this.closed && this.client.connected;
  }

  /** Subscribes topics that are new and unsubscribes the ones no longer given. */
  sync(topics: Iterable<string>): void {
    if (this.closed) return;
    const wanted = new Set(topics);
    const added = [...wanted].filter((topic) => !this.topics.has(topic));
    const removed = [...this.topics].filter((topic) => !wanted.has(topic));
    for (const topic of removed) this.topics.delete(topic);
    for (const topic of added) this.topics.add(topic);
    if (removed.length) this.client.unsubscribe(removed);
    if (added.length) this.client.subscribe(added, { qos: this.qos });
  }

  /**
   * Disconnects gracefully, so the broker does not publish the Last Will;
   * a broker that does not answer in time is dropped.
   */
  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.onClose();
    let timer: NodeJS.Timeout | undefined;
    const graceful = this.client.connected
      ? this.client.endAsync(false).catch(() => undefined)
      : Promise.resolve();
    const deadline = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, MQTT_CLOSE_TIMEOUT_MS);
    });
    await Promise.race([graceful, deadline]);
    clearTimeout(timer);
    await this.client.endAsync(true).catch(() => undefined);
  }
}

/**
 * Opens MQTT connections for the tag collector (subscriptions), for writes
 * (one pooled connection per broker config, closed when idle) and for
 * connection tests.
 */
@Injectable()
export class MqttClientService implements OnModuleDestroy {
  private readonly publishers = new Map<
    string,
    { client: MqttClient; ready: Promise<void>; lastUsed: number }
  >();
  /** Open sessions per broker config; writes go through them when connected. */
  private readonly sessions = new Map<string, Set<MqttSession>>();
  private sweepTimer?: NodeJS.Timeout;

  constructor(@Optional() private readonly config?: ConfigService) {}

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.sweepTimer);
    await Promise.all(
      [...this.publishers.values()].map(({ client }) =>
        client.endAsync(true).catch(() => undefined),
      ),
    );
    this.publishers.clear();
  }

  /**
   * Opens a session that stays connected until it is closed. Throws
   * MqttHostNotAllowedError for a broker outside MQTT_ALLOWED_HOSTS.
   */
  open(
    config: MqttConnectionConfig,
    handlers: MqttSessionHandlers,
  ): MqttSession {
    this.assertHostAllowed(config);
    const key = configKey(config);
    const client = this.connectClient(config, MQTT_RECONNECT_MS, true);
    const session = new MqttSession(client, config.qos, () => {
      const open = this.sessions.get(key);
      open?.delete(session);
      if (open && !open.size) this.sessions.delete(key);
    });
    const sessions = this.sessions.get(key) ?? new Set<MqttSession>();
    sessions.add(session);
    this.sessions.set(key, sessions);
    client.on('connect', () => {
      session.failures = 0;
      session.lastError = undefined;
      client.options.reconnectPeriod = MQTT_RECONNECT_MS;
      handlers.onStatus(true);
    });
    // mqtt.js reads the period when it schedules the next attempt.
    client.on('reconnect', () => {
      session.failures += 1;
      client.options.reconnectPeriod = mqttReconnectDelay(session.failures);
    });
    client.on('error', (error) => {
      session.lastError = errorMessage(error);
      handlers.onStatus(false, session.lastError);
    });
    client.on('offline', () => {
      session.lastError ??= 'Broker is unreachable';
      handlers.onStatus(false, 'Broker is unreachable');
    });
    client.on('message', (topic, payload) =>
      handlers.onMessage(topic, payload),
    );
    return session;
  }

  /** Health of the connections of a config; undefined when none is open. */
  stats(config: MqttConnectionConfig): MqttConnectionStats | undefined {
    const sessions = [...(this.sessions.get(configKey(config)) ?? [])];
    const publisher = this.publishers.get(configKey(config));
    if (!sessions.length && !publisher) return undefined;
    return {
      connected:
        sessions.some((session) => session.connected) ||
        !!publisher?.client.connected,
      failures: sessions.length
        ? Math.min(...sessions.map((session) => session.failures))
        : 0,
      lastError: sessions.find((session) => session.lastError)?.lastError,
    };
  }

  /** Closes the write connection of (previous) settings; sessions belong to readers. */
  async release(raw: unknown): Promise<void> {
    const config = tryNormalizeMqttConfig(raw);
    if (!config) return;
    const key = configKey(config);
    const publisher = this.publishers.get(key);
    if (!publisher) return;
    this.publishers.delete(key);
    await publisher.client.endAsync(true).catch(() => undefined);
  }

  /** Publishes one value. Rejects with a readable message when it fails. */
  async publish(
    config: MqttConnectionConfig,
    topic: string,
    payload: string,
    options: { retain?: boolean } = {},
  ): Promise<void> {
    this.assertHostAllowed(config);
    const publishOptions = { qos: config.qos, retain: options.retain ?? false };
    // An open session to the same broker carries the write: no second
    // connection (brokers with client ID rules may refuse one).
    const session = [...(this.sessions.get(configKey(config)) ?? [])].find(
      (candidate) => candidate.connected,
    );
    try {
      if (session) {
        await session.client.publishAsync(topic, payload, publishOptions);
        return;
      }
      const publisher = this.publisher(config);
      await publisher.ready;
      await publisher.client.publishAsync(topic, payload, publishOptions);
    } catch (error) {
      throw new Error(errorMessage(error));
    }
  }

  /** Connects once and disconnects; never throws. */
  async test(config: MqttConnectionConfig): Promise<MqttTestResult> {
    try {
      this.assertHostAllowed(config);
    } catch (error) {
      return { connected: false, error: (error as Error).message };
    }
    const started = Date.now();
    // A test never takes over the client ID of a live session.
    const client = this.connectClient({ ...config, clientId: undefined }, 0);
    try {
      await this.whenConnected(client, config.connectTimeoutMs);
      return { connected: true, latencyMs: Date.now() - started };
    } catch (error) {
      return { connected: false, error: errorMessage(error) };
    } finally {
      await client.endAsync(true).catch(() => undefined);
    }
  }

  /** Hosts from MQTT_ALLOWED_HOSTS; "*" allows any. */
  private assertHostAllowed(config: MqttConnectionConfig): void {
    const allowed = (
      this.config?.get<string>('MQTT_ALLOWED_HOSTS') ??
      'localhost,127.0.0.1,::1'
    )
      .split(',')
      .map((host) =>
        host
          .trim()
          .replace(/^\[|\]$/g, '')
          .toLowerCase(),
      )
      .filter(Boolean);
    const host = new URL(config.endpoint).hostname
      .replace(/^\[|\]$/g, '')
      .toLowerCase();
    if (!allowed.includes('*') && !allowed.includes(host))
      throw new MqttHostNotAllowedError();
  }

  /**
   * Opens a client; protected so tests can replace the network. Only a
   * session (`session`) uses the persistent session and the Last Will:
   * publishers and tests are short-lived helpers with their own client IDs.
   */
  protected connectClient(
    config: MqttConnectionConfig,
    reconnectPeriod: number,
    session = false,
  ): MqttClient {
    const options: IClientOptions = {
      clientId:
        config.clientId ??
        `fine-designer-${Math.random().toString(16).slice(2, 10)}`,
      username: config.username,
      password: config.password,
      connectTimeout: config.connectTimeoutMs,
      keepalive: MQTT_KEEPALIVE_S,
      reconnectPeriod,
      clean: !(session && config.cleanSession === false),
      resubscribe: true,
      ...(session && config.will
        ? {
            will: {
              topic: config.will.topic,
              payload: Buffer.from(config.will.payload),
              qos: config.qos,
              retain: config.will.retain,
            },
          }
        : {}),
    };
    const client = connect(config.endpoint, options);
    // An unhandled 'error' event would crash the process; callers add their own.
    client.on('error', () => undefined);
    return client;
  }

  private publisher(config: MqttConnectionConfig) {
    const key = JSON.stringify(config);
    const current = this.publishers.get(key);
    if (current && !current.client.disconnecting) {
      current.lastUsed = Date.now();
      return current;
    }
    // A fixed client ID would make the broker drop the collector's session.
    const client = this.connectClient(
      { ...config, clientId: undefined },
      MQTT_RECONNECT_MS,
    );
    const ready = this.whenConnected(client, config.connectTimeoutMs);
    ready.catch(() => {
      if (this.publishers.get(key)?.client === client)
        this.publishers.delete(key);
      void client.endAsync(true).catch(() => undefined);
    });
    const entry = { client, ready, lastUsed: Date.now() };
    this.publishers.set(key, entry);
    this.sweepTimer ??= setInterval(() => this.sweep(), MQTT_PUBLISHER_IDLE_MS);
    this.sweepTimer.unref();
    return entry;
  }

  private sweep(): void {
    const cutoff = Date.now() - MQTT_PUBLISHER_IDLE_MS;
    for (const [key, entry] of this.publishers) {
      if (entry.lastUsed >= cutoff) continue;
      this.publishers.delete(key);
      void entry.client.endAsync(true).catch(() => undefined);
    }
    if (!this.publishers.size) {
      clearInterval(this.sweepTimer);
      this.sweepTimer = undefined;
    }
  }

  private whenConnected(client: MqttClient, timeoutMs: number): Promise<void> {
    if (client.connected) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }));
      }, timeoutMs);
      const onConnect = () => {
        cleanup();
        resolve();
      };
      const onError = (error: Error) => {
        cleanup();
        reject(error);
      };
      const cleanup = () => {
        clearTimeout(timer);
        client.off('connect', onConnect);
        client.off('error', onError);
      };
      client.on('connect', onConnect);
      client.on('error', onError);
    });
  }
}
