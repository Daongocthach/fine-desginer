import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import type { TestConnectionDto } from '../dto/test-connection.dto';
import {
  ModbusAddressError,
  modbusPointOf,
  modbusValueKey,
} from '../modbus/modbus-address';
import type { ModbusClientService } from '../modbus/modbus-client.service';
import {
  ModbusConfigError,
  modbusEndpointKey,
  normalizeModbusConfig,
  tryNormalizeModbusConfig,
  type ModbusConnectionConfig,
} from '../modbus/modbus-config';
import {
  encodeModbusWrite,
  ModbusValueError,
  type ModbusWritePayload,
} from '../modbus/modbus-encoder';
import { modbusErrorMessage, toModbusError } from '../modbus/modbus-errors';
import { pollModbus, type ModbusPollState } from '../modbus/modbus-poll';
import { normalizeModbusTag } from '../modbus/modbus-tag';
import { MODBUS_TYPES } from '../modbus/modbus.constants';
import type { ModbusService } from '../modbus/modbus.service';
import type { StoredTagValue } from '../tag-value-store.service';
import {
  TAG_ERROR_TTL_MS,
  TAG_LIVE_TTL_MS,
  TAG_POLL_INTERVAL_MS,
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
import type { ReaderState } from './reader-state';

/** Modbus TCP, and Modbus RTU/ASCII on a serial port or through a TCP gateway. */
/** Registers one FC16 request may write (Modbus Application Protocol). */
const MODBUS_MAX_WRITE_REGISTERS = 123;

export class ModbusDriver implements DatasourceDriver {
  readonly id = 'modbus';
  readonly types = MODBUS_TYPES;
  readonly live = true;
  readonly uniqueTagNames = true;
  readonly configHasSecrets = false;

  constructor(
    private readonly client?: ModbusClientService,
    private readonly service?: ModbusService,
  ) {}

  normalizeConfig(
    type: string,
    config: Record<string, unknown>,
  ): Record<string, unknown> {
    try {
      return { ...normalizeModbusConfig(config, type) };
    } catch (error) {
      if (error instanceof ModbusConfigError)
        throw new BadRequestException({
          message: error.message,
          code: 'MODBUS_CONFIG_INVALID',
          field: error.field,
        });
      throw error;
    }
  }

  endpointKey(type: string, config: unknown): string | null {
    return modbusEndpointKey(config, type);
  }

  async test(
    datasource: DriverDatasource,
    dto: TestConnectionDto,
  ): Promise<ConnectionTestResult> {
    if (this.service) return this.service.test(datasource, dto);
    return {
      datasourceId: datasource.id,
      name: datasource.name,
      type: datasource.type.trim().toUpperCase(),
      supported: false,
      connected: false,
      status: 'UNSUPPORTED',
      tagCount: datasource._count.tags,
      checkedAt: new Date().toISOString(),
      message: 'Modbus testing is not available',
    };
  }

  async release(config: unknown): Promise<void> {
    await this.client?.release(config);
  }

  normalizeTag(tag: DriverTagInput, index?: number): NormalizedTag {
    try {
      return { ...normalizeModbusTag(tag) };
    } catch (error) {
      if (error instanceof ModbusAddressError)
        throw new BadRequestException({
          message:
            index === undefined
              ? error.message
              : `Tag ${index + 1}: ${error.message}`,
          code: 'MODBUS_TAG_INVALID',
          field: error.field,
          index,
        });
      throw error;
    }
  }

  /**
   * A key describing address, type and decoding; a tag that is not a valid
   * Modbus point gets a key the collector reports as a configuration error.
   */
  valueKey(tag: {
    id: string;
    address: string;
    dataType: string;
    config: unknown;
  }): string {
    try {
      return modbusValueKey(modbusPointOf(tag));
    } catch {
      return `mb|invalid|${tag.id}`;
    }
  }

  stats(type: string, config: unknown): DriverConnectionStats | undefined {
    const normalized = tryNormalizeModbusConfig(config, type);
    const stats = normalized ? this.client?.stats(normalized) : undefined;
    if (!stats) return undefined;
    return {
      connected: stats.connected,
      queued: stats.queued,
      failures: stats.failures,
      lastError: stats.lastError && modbusErrorMessage(stats.lastError),
    };
  }

  /**
   * Encodes the value for a Modbus tag (data type, byte order, scale) and
   * writes the coil or holding registers. Returns "Good"; a PLC exception is
   * a 409, a communication failure a 502.
   */
  async write(tag: DriverTag, value: DriverWriteValue): Promise<string> {
    const { config, payload } = this.encode(tag, value);
    await this.send(config, payload);
    return 'Good';
  }

  /**
   * Holding register writes that touch each other are merged into one FC16
   * request (at most 123 registers); coils are written one by one. A failed
   * request fails the tags it carried; an invalid value fails its tag only.
   */
  async writeMany(
    writes: { tag: DriverTag; value: DriverWriteValue }[],
  ): Promise<string[]> {
    const statuses: string[] = new Array<string>(writes.length);
    const encoded: {
      index: number;
      config: ModbusConnectionConfig;
      payload: ModbusWritePayload;
    }[] = [];
    writes.forEach(({ tag, value }, index) => {
      try {
        encoded.push({ index, ...this.encode(tag, value) });
      } catch (error) {
        statuses[index] = failureStatus(error);
      }
    });
    for (const batch of mergeWrites(encoded)) {
      try {
        await this.send(batch.config, batch.payload);
        for (const index of batch.indexes) statuses[index] = 'Good';
      } catch (error) {
        for (const index of batch.indexes)
          statuses[index] = failureStatus(error);
      }
    }
    return statuses;
  }

  private encode(
    tag: DriverTag,
    value: DriverWriteValue,
  ): { config: ModbusConnectionConfig; payload: ModbusWritePayload } {
    if (!this.client)
      throw new BadRequestException('Modbus writes are not available');
    try {
      return {
        config: normalizeModbusConfig(
          tag.datasource.config,
          tag.datasource.type,
        ),
        payload: encodeModbusWrite(modbusPointOf(tag), value),
      };
    } catch (error) {
      if (
        error instanceof ModbusValueError ||
        error instanceof ModbusAddressError ||
        error instanceof ModbusConfigError
      )
        throw new BadRequestException(error.message);
      throw error;
    }
  }

  /** Sends one write; a PLC exception is a 409, a communication failure a 502. */
  private async send(
    config: ModbusConnectionConfig,
    payload: ModbusWritePayload,
  ): Promise<void> {
    if (!this.client)
      throw new BadRequestException('Modbus writes are not available');
    try {
      await this.client.write(config, payload);
    } catch (error) {
      const failure = toModbusError(error);
      if (failure.code === 'MODBUS_EXCEPTION')
        throw new ConflictException({
          message: `Modbus PLC rejected the write: ${failure.exceptionName}`,
          code: 'MODBUS_EXCEPTION',
          exceptionCode: failure.exceptionCode,
        });
      if (
        failure.code === 'HOST_NOT_ALLOWED' ||
        failure.code === 'PORT_NOT_ALLOWED'
      )
        throw new ForbiddenException({
          message: modbusErrorMessage(failure),
          code: failure.code,
        });
      throw new BadGatewayException({
        message: modbusErrorMessage(failure),
        code: failure.code,
      });
    }
  }

  createReader(state: ReaderState): DatasourceReader | undefined {
    return this.client ? new ModbusReader(this.client, state) : undefined;
  }
}

/** Status of a tag whose write failed: the error code, or its message. */
function failureStatus(error: unknown): string {
  const response =
    error && typeof error === 'object' && 'getResponse' in error
      ? (error as { getResponse(): unknown }).getResponse()
      : undefined;
  if (response && typeof response === 'object' && 'code' in response)
    return String((response as { code: unknown }).code);
  return error instanceof Error ? error.message : 'WRITE_FAILED';
}

/**
 * Groups encoded writes into requests: holding registers of one device that
 * follow each other without gap or overlap become one block. Later writes to
 * the same register are never merged, so the order stays as given.
 */
function mergeWrites(
  writes: {
    index: number;
    config: ModbusConnectionConfig;
    payload: ModbusWritePayload;
  }[],
): {
  config: ModbusConnectionConfig;
  payload: ModbusWritePayload;
  indexes: number[];
}[] {
  const batches: {
    config: ModbusConnectionConfig;
    payload: ModbusWritePayload;
    indexes: number[];
  }[] = [];
  for (const write of writes) {
    const last = batches[batches.length - 1];
    const { payload } = write;
    if (
      last &&
      last.payload.area === 'HR' &&
      payload.area === 'HR' &&
      JSON.stringify(last.config) === JSON.stringify(write.config) &&
      last.payload.offset + last.payload.registers.length === payload.offset &&
      last.payload.registers.length + payload.registers.length <=
        MODBUS_MAX_WRITE_REGISTERS
    ) {
      last.payload = {
        area: 'HR',
        offset: last.payload.offset,
        registers: [...last.payload.registers, ...payload.registers],
      };
      last.indexes.push(write.index);
      continue;
    }
    batches.push({
      config: write.config,
      payload: write.payload,
      indexes: [write.index],
    });
  }
  return batches;
}

/**
 * Polls the watched tags once per configured interval. The collector never
 * runs two cycles of a datasource at once, so a slow PLC is never polled
 * twice; results of a reader stopped meanwhile are dropped.
 */
class ModbusReader implements DatasourceReader {
  private readonly config: ModbusConnectionConfig | null;
  private lastPollAt = 0;
  private readonly poll: ModbusPollState = {
    isolated: new Set(),
    lastGood: new Map(),
  };

  constructor(
    private readonly client: ModbusClientService,
    private readonly state: ReaderState,
  ) {
    this.config = tryNormalizeModbusConfig(state.rawConfig, state.type);
  }

  async cycle(keys: string[], now: number): Promise<void> {
    const { state } = this;
    const interval = this.config?.pollIntervalMs ?? TAG_POLL_INTERVAL_MS;
    // The tick is 1 s; a little slack keeps a 1 s interval from skipping ticks.
    if (now - this.lastPollAt < interval - TAG_POLL_INTERVAL_MS / 2) return;
    this.lastPollAt = now;
    const watched = new Set(keys);
    for (const key of this.poll.lastGood.keys())
      if (!watched.has(key)) this.poll.lastGood.delete(key);

    let result;
    try {
      result = await pollModbus(this.client, this.config, keys, this.poll);
    } catch (error) {
      state.logger.warn(
        `Polling Modbus datasource ${state.datasourceId} failed: ${(error as Error).name}`,
      );
      return;
    }
    if (state.stopped) return;
    await state.writeChanged(result.values);
    if (state.stopped) return;
    if (result.error) {
      await state.failed(
        modbusErrorMessage(result.error),
        Math.max(TAG_ERROR_TTL_MS, interval * 2),
      );
      return;
    }
    // Values stay current until the next poll is due (plus its timeout).
    await state.store.markLive(
      state.datasourceId,
      Math.max(TAG_LIVE_TTL_MS, interval * 2 + (this.config?.timeoutMs ?? 0)),
    );
    state.recovered();
  }

  async readMissing(keys: string[]): Promise<Map<string, StoredTagValue>> {
    const result = await pollModbus(this.client, this.config, keys);
    await this.state.store.write(this.state.datasourceId, result.values);
    if (result.error)
      await this.state.store.setError(
        this.state.datasourceId,
        modbusErrorMessage(result.error),
        TAG_ERROR_TTL_MS,
      );
    return result.values;
  }

  async stop(): Promise<void> {}
}
