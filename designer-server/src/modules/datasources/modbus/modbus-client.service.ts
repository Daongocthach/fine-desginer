import { Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import ModbusRTU from 'modbus-serial';
import {
  isModbusHostAllowed,
  isSerialConfig,
  isSerialPortAllowed,
  tryNormalizeModbusConfig,
  type ModbusConnectionConfig,
} from './modbus-config';
import { isBitArea } from './modbus-address';
import { ModbusError, toModbusError } from './modbus-errors';
import type { ModbusWritePayload } from './modbus-encoder';
import {
  MODBUS_IDLE_CLOSE_MS,
  MODBUS_MAX_QUEUED_REQUESTS,
  MODBUS_RECONNECT_BASE_MS,
  MODBUS_RECONNECT_MAX_MS,
  type ModbusArea,
} from './modbus.constants';

export interface ModbusReadRequest {
  area: ModbusArea;
  offset: number;
  quantity: number;
}

export interface ModbusRawRead {
  /** Register words (HR/IR). */
  registers?: number[];
  /** Bit values (CO/DI). */
  bits?: boolean[];
  /** When the response arrived (epoch ms). */
  readAt: number;
  latencyMs: number;
}

export interface ModbusWriteResult {
  /** When the PLC confirmed the write (epoch ms). */
  writtenAt: number;
  latencyMs: number;
}

export interface ModbusProbeResult {
  tcp: { ok: boolean; latencyMs?: number; error?: ModbusError };
  /** Present when a read was requested and the TCP connection opened. */
  read?:
    | ({ ok: true } & ModbusRawRead)
    | { ok: false; latencyMs: number; error: ModbusError };
}

interface PooledConnection {
  key: string;
  config: ModbusConnectionConfig;
  /** Line settings a shared serial port was opened with. */
  lineKey: string;
  client: ModbusRTU | null;
  /** Requests run one after another on a connection; this is the last one. */
  tail: Promise<unknown>;
  queued: number;
  failures: number;
  /** No reconnect is attempted before this time (epoch ms). */
  retryAt: number;
  lastError?: ModbusError;
  lastUsedAt: number;
  closed: boolean;
}

/**
 * Modbus client on top of modbus-serial. One socket per PLC endpoint
 * (host, port, unit, timeout) is shared by every caller; requests on it are
 * queued and sent one at a time, so a slow PLC is never asked twice at once.
 * A broken socket is closed and reopened with exponential backoff.
 *
 * Modbus RTU devices share a bus: every connection to one serial port, or to
 * one RTU-over-TCP gateway, uses a single port/socket whatever its unit, and
 * the unit is set per request.
 */
@Injectable()
export class ModbusClientService implements OnModuleDestroy {
  private readonly logger = new Logger(ModbusClientService.name);
  private readonly pool = new Map<string, PooledConnection>();
  private readonly idleTimer: NodeJS.Timeout;

  constructor(@Optional() private readonly config?: ConfigService) {
    this.idleTimer = setInterval(() => this.closeIdle(), 60_000);
    this.idleTimer.unref();
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.idleTimer);
    await Promise.all(
      [...this.pool.values()].map((connection) => this.dispose(connection)),
    );
  }

  /**
   * Throws HOST_NOT_ALLOWED (PORT_NOT_ALLOWED for a serial port) unless the
   * backend may connect to the device.
   */
  assertHostAllowed(config: ModbusConnectionConfig): void {
    if (isSerialConfig(config)) {
      const ports =
        this.config?.get<string>('MODBUS_ALLOWED_SERIAL_PORTS') ?? '';
      if (!isSerialPortAllowed(config.path, ports))
        throw new ModbusError('PORT_NOT_ALLOWED');
      return;
    }
    const policy =
      this.config?.get<string>('MODBUS_ALLOWED_HOSTS') ?? '127.0.0.1';
    if (!isModbusHostAllowed(config.host, policy))
      throw new ModbusError('HOST_NOT_ALLOWED');
  }

  /**
   * Reads one block through the shared connection. During reconnect backoff
   * the last connection error is returned at once, unless `ignoreBackoff`
   * (an explicit user action) asks to try again now.
   */
  read(
    config: ModbusConnectionConfig,
    request: ModbusReadRequest,
    { ignoreBackoff = false }: { ignoreBackoff?: boolean } = {},
  ): Promise<ModbusRawRead> {
    return this.enqueue(
      config,
      (client) => this.send(client, request),
      ignoreBackoff,
    );
  }

  /**
   * Writes one coil (FC05) or a block of holding registers (FC06 for one
   * register, FC16 for more) through the shared connection, queued with the
   * reads. A write is an operator action, so reconnect backoff is ignored;
   * it is never retried.
   */
  write(
    config: ModbusConnectionConfig,
    payload: ModbusWritePayload,
  ): Promise<ModbusWriteResult> {
    return this.enqueue(
      config,
      (client) => this.sendWrite(client, payload),
      true,
    );
  }

  /** Runs `operation` on the shared connection after the queued requests. */
  private enqueue<T>(
    config: ModbusConnectionConfig,
    operation: (client: ModbusRTU) => Promise<T>,
    ignoreBackoff: boolean,
  ): Promise<T> {
    try {
      this.assertHostAllowed(config);
    } catch (error) {
      return Promise.reject(error);
    }
    let connection: PooledConnection;
    try {
      connection = this.connection(config);
    } catch (error) {
      return Promise.reject(error);
    }
    if (connection.queued >= MODBUS_MAX_QUEUED_REQUESTS)
      return Promise.reject(new ModbusError('BUSY'));
    connection.queued += 1;
    const run = connection.tail.then(() =>
      this.run(connection, config, operation, ignoreBackoff),
    );
    connection.tail = run.catch(() => undefined);
    return run.finally(() => {
      connection.queued -= 1;
      connection.lastUsedAt = Date.now();
    });
  }

  /**
   * Checks a PLC: first whether TCP connects, then (when `request` is given)
   * whether it answers a Modbus read. Normally this runs on a dedicated
   * socket. When the shared connection to the same endpoint is already open
   * it is reused instead: many PLCs accept a single Modbus TCP client, and a
   * second socket would be closed by the PLC right after it connects.
   * A serial port or RTU gateway is a shared bus and is always probed through
   * the shared connection.
   */
  async probe(
    config: ModbusConnectionConfig,
    request?: ModbusReadRequest,
  ): Promise<ModbusProbeResult> {
    this.assertHostAllowed(config);
    if (
      this.isSharedBus(config) ||
      this.pool.get(this.poolKey(config))?.client?.isOpen
    )
      return this.probeShared(config, request);
    const client = this.createClient();
    const connectStart = Date.now();
    try {
      await this.connect(client, config);
    } catch (error) {
      return { tcp: { ok: false, error: toModbusError(error) } };
    }
    const tcp = { ok: true, latencyMs: Date.now() - connectStart };
    if (!request) {
      this.closeClient(client);
      return { tcp };
    }
    const readStart = Date.now();
    try {
      const result = await this.send(client, request);
      return { tcp, read: { ok: true, ...result } };
    } catch (error) {
      return {
        tcp,
        read: {
          ok: false,
          latencyMs: Date.now() - readStart,
          error: toModbusError(error),
        },
      };
    } finally {
      this.closeClient(client);
    }
  }

  /** Probe over the shared connection (single-client PLCs, buses). */
  private async probeShared(
    config: ModbusConnectionConfig,
    request?: ModbusReadRequest,
  ): Promise<ModbusProbeResult> {
    const tcp = { ok: true, latencyMs: 0 };
    if (!request) {
      if (this.isSharedOpen(config)) return { tcp };
      const start = Date.now();
      try {
        await this.enqueue(config, () => Promise.resolve(), true);
        return { tcp: { ok: true, latencyMs: Date.now() - start } };
      } catch (error) {
        return { tcp: { ok: false, error: toModbusError(error) } };
      }
    }
    const start = Date.now();
    try {
      const result = await this.read(config, request, { ignoreBackoff: true });
      return { tcp, read: { ok: true, ...result } };
    } catch (error) {
      const failure = toModbusError(error);
      // The shared socket broke: report the connection failure, not a read.
      if (failure.breaksConnection && !this.isSharedOpen(config))
        return { tcp: { ok: false, error: failure } };
      return {
        tcp,
        read: { ok: false, latencyMs: Date.now() - start, error: failure },
      };
    }
  }

  private isSharedOpen(config: ModbusConnectionConfig): boolean {
    return !!this.pool.get(this.poolKey(config))?.client?.isOpen;
  }

  /** Closes the shared connection of a (previous) datasource config. */
  async release(raw: unknown): Promise<void> {
    const config = tryNormalizeModbusConfig(raw);
    if (!config) return;
    const connection = this.pool.get(this.poolKey(config));
    if (connection) await this.dispose(connection);
  }

  /** Health of the shared connection of a config (undefined: none pooled). */
  stats(config: ModbusConnectionConfig):
    | {
        connected: boolean;
        queued: number;
        failures: number;
        lastError?: ModbusError;
      }
    | undefined {
    const connection = this.pool.get(this.poolKey(config));
    if (!connection || connection.closed) return undefined;
    return {
      connected: !!connection.client?.isOpen,
      queued: connection.queued,
      failures: connection.failures,
      lastError: connection.lastError,
    };
  }

  /** Open shared connections, for tests and diagnostics. */
  get openConnections(): number {
    return [...this.pool.values()].filter((c) => c.client?.isOpen).length;
  }

  protected createClient(): ModbusRTU {
    return new ModbusRTU();
  }

  /** Serial ports and RTU gateways serve every unit on one connection. */
  private isSharedBus(config: ModbusConnectionConfig): boolean {
    return config.transport !== undefined;
  }

  private poolKey(config: ModbusConnectionConfig): string {
    if (isSerialConfig(config)) return `serial:${config.path}`;
    if (config.transport === 'RTU_OVER_TCP')
      return `rtu-tcp:${config.host}:${config.port}`;
    return `${config.host}:${config.port}/${config.unitId}/${config.timeoutMs}`;
  }

  private lineKey(config: ModbusConnectionConfig): string {
    return isSerialConfig(config)
      ? `${config.transport}/${config.baudRate}/${config.dataBits}/${config.parity}/${config.stopBits}`
      : '';
  }

  /**
   * The pooled connection of the config. A serial port opened with other line
   * settings (another connection on the same port) is a configuration error.
   */
  private connection(config: ModbusConnectionConfig): PooledConnection {
    const key = this.poolKey(config);
    const lineKey = this.lineKey(config);
    let connection = this.pool.get(key);
    if (connection && !connection.closed && connection.lineKey !== lineKey)
      throw new ModbusError(
        'CONFIG_ERROR',
        undefined,
        'The serial port is already open with other line settings',
      );
    if (!connection || connection.closed) {
      connection = {
        key,
        config,
        lineKey,
        client: null,
        tail: Promise.resolve(),
        queued: 0,
        failures: 0,
        retryAt: 0,
        lastUsedAt: Date.now(),
        closed: false,
      };
      this.pool.set(key, connection);
    }
    return connection;
  }

  private async run<T>(
    connection: PooledConnection,
    config: ModbusConnectionConfig,
    operation: (client: ModbusRTU) => Promise<T>,
    ignoreBackoff: boolean,
  ): Promise<T> {
    if (connection.closed) throw new ModbusError('CONNECTION_CLOSED');
    if (!connection.client?.isOpen) {
      if (
        !ignoreBackoff &&
        connection.lastError &&
        Date.now() < connection.retryAt
      )
        throw connection.lastError;
      this.closeClient(connection.client);
      connection.client = null;
      const client = this.createClient();
      try {
        await this.connect(client, connection.config);
      } catch (error) {
        const failure = toModbusError(error);
        this.failed(connection, failure);
        this.closeClient(client);
        throw failure;
      }
      if (connection.closed) {
        this.closeClient(client);
        throw new ModbusError('CONNECTION_CLOSED');
      }
      connection.client = client;
    }
    try {
      // On a shared bus the unit (and its timeout) belong to the request.
      connection.client.setID(config.unitId);
      connection.client.setTimeout(config.timeoutMs);
      const result = await operation(connection.client);
      connection.failures = 0;
      connection.lastError = undefined;
      return result;
    } catch (error) {
      const failure = toModbusError(error);
      if (failure.breaksConnection) {
        // A late answer must never be taken for the next request's.
        this.closeClient(connection.client);
        connection.client = null;
        this.failed(connection, failure);
      }
      throw failure;
    }
  }

  private failed(connection: PooledConnection, error: ModbusError): void {
    connection.failures += 1;
    connection.lastError = error;
    connection.retryAt =
      Date.now() +
      Math.min(
        MODBUS_RECONNECT_MAX_MS,
        MODBUS_RECONNECT_BASE_MS * 2 ** (connection.failures - 1),
      );
  }

  /** Opens the socket or serial port, bounded by the configured timeout. */
  private async connect(
    client: ModbusRTU,
    config: ModbusConnectionConfig,
  ): Promise<void> {
    client.setTimeout(config.timeoutMs);
    let timer: NodeJS.Timeout | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new ModbusError('TIMEOUT')),
        config.timeoutMs,
      );
    });
    try {
      await Promise.race([this.open(client, config), deadline]);
      client.setID(config.unitId);
    } catch (error) {
      this.closeClient(client);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  private open(
    client: ModbusRTU,
    config: ModbusConnectionConfig,
  ): Promise<void> {
    if (isSerialConfig(config)) {
      const options = {
        baudRate: config.baudRate,
        dataBits: config.dataBits as 7 | 8,
        parity: config.parity,
        stopBits: config.stopBits as 1 | 2,
      };
      return config.transport === 'ASCII'
        ? client.connectAsciiSerial(config.path, options)
        : client.connectRTUBuffered(config.path, options);
    }
    // Raw RTU frames on a TCP socket (serial device servers, "transparent"
    // gateways). modbus-serial's connectTcpRTUBuffered sends Modbus TCP frames.
    if (config.transport === 'RTU_OVER_TCP')
      return client.connectTelnet(config.host, { port: config.port });
    return client.connectTCP(config.host, { port: config.port });
  }

  private async send(
    client: ModbusRTU,
    { area, offset, quantity }: ModbusReadRequest,
  ): Promise<ModbusRawRead> {
    const start = Date.now();
    if (isBitArea(area)) {
      const result =
        area === 'CO'
          ? await client.readCoils(offset, quantity)
          : await client.readDiscreteInputs(offset, quantity);
      if (!Array.isArray(result?.data) || result.data.length < quantity)
        throw new ModbusError('INVALID_RESPONSE');
      const readAt = Date.now();
      return {
        bits: result.data.slice(0, quantity).map(Boolean),
        readAt,
        latencyMs: readAt - start,
      };
    }
    const result =
      area === 'HR'
        ? await client.readHoldingRegisters(offset, quantity)
        : await client.readInputRegisters(offset, quantity);
    if (!Array.isArray(result?.data) || result.data.length !== quantity)
      throw new ModbusError('INVALID_RESPONSE');
    const readAt = Date.now();
    return {
      registers: result.data.map((word) => word & 0xffff),
      readAt,
      latencyMs: readAt - start,
    };
  }

  private async sendWrite(
    client: ModbusRTU,
    payload: ModbusWritePayload,
  ): Promise<ModbusWriteResult> {
    const start = Date.now();
    if (payload.area === 'CO') {
      await client.writeCoil(payload.offset, payload.bit);
    } else {
      const { offset, registers } = payload;
      if (
        registers.length === 0 ||
        registers.some(
          (word) => !Number.isInteger(word) || word < 0 || word > 0xffff,
        )
      )
        throw new ModbusError('CONFIG_ERROR');
      if (registers.length === 1)
        await client.writeRegister(offset, registers[0]);
      else await client.writeRegisters(offset, registers);
    }
    const writtenAt = Date.now();
    return { writtenAt, latencyMs: writtenAt - start };
  }

  private closeClient(client: ModbusRTU | null | undefined): void {
    if (!client) return;
    try {
      client.destroy(() => undefined);
    } catch (error) {
      this.logger.debug(
        `Closing a Modbus socket failed: ${error instanceof Error ? error.name : 'error'}`,
      );
    }
  }

  private async dispose(connection: PooledConnection): Promise<void> {
    connection.closed = true;
    if (this.pool.get(connection.key) === connection)
      this.pool.delete(connection.key);
    // Requests already queued finish (or fail) first.
    await connection.tail;
    this.closeClient(connection.client);
    connection.client = null;
  }

  private closeIdle(now = Date.now()): void {
    for (const connection of this.pool.values()) {
      if (
        connection.queued === 0 &&
        now - connection.lastUsedAt > MODBUS_IDLE_CLOSE_MS
      )
        void this.dispose(connection);
    }
  }
}
