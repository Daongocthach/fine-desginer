import type { ModbusWriteDto } from '../dto/modbus-write.dto';
import { encodeModbusWrite, ModbusValueError } from './modbus-encoder';
import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma.service';
import type { ModbusReadDto } from '../dto/modbus-read.dto';
import type { TestConnectionDto } from '../dto/test-connection.dto';
import {
  ModbusAddressError,
  assertModbusPoint,
  isBitArea,
  modbusPointOf,
  modbusWidth,
  normalizeModbusDecoding,
  type ModbusPoint,
} from './modbus-address';
import {
  ModbusClientService,
  type ModbusReadRequest,
} from './modbus-client.service';
import {
  ModbusConfigError,
  modbusAddressLabel,
  normalizeModbusConfig,
  type ModbusConnectionConfig,
} from './modbus-config';
import { ModbusError } from './modbus-errors';
import { decodePoint, type DecodedPoint } from './modbus-values';
import {
  MODBUS_MAX_ADDRESS,
  MODBUS_QUALITY,
  MODBUS_READ_MAX_BITS,
  MODBUS_READ_MAX_REGISTERS,
  MODBUS_TEST_MIN_INTERVAL_MS,
  isModbusType,
  type ModbusArea,
} from './modbus.constants';

/**
 * Outcome of a Modbus test, from worst to best:
 * CONFIG_ERROR / HOST_NOT_ALLOWED: the saved settings cannot be used;
 * TIMEOUT, CONNECTION_REFUSED, HOST_UNREACHABLE, ...: TCP or Modbus failed;
 * MODBUS_EXCEPTION: the PLC answered with an exception (address/function);
 * TCP_OK: the socket opened, no register was read (nothing to read yet);
 * READ_OK: the PLC answered a Modbus read with data.
 */
export type ModbusTestStatus =
  | 'READ_OK'
  | 'TCP_OK'
  | 'MODBUS_EXCEPTION'
  | Exclude<ModbusError['code'], 'MODBUS_EXCEPTION'>;

export interface ModbusProbeTarget extends ModbusReadRequest {
  source: 'TAG' | 'ADDRESS';
  tagId?: string;
  tagName?: string;
}

export interface ModbusTestResult {
  datasourceId: string;
  name: string;
  type: 'MODBUS_TCP' | 'MODBUS_RTU';
  supported: true;
  /** The TCP connection opened (not proof that Modbus reads work). */
  connected: boolean;
  status: ModbusTestStatus;
  errorCode?: ModbusError['code'];
  exceptionCode?: number;
  exceptionName?: string;
  /** Config field that is invalid, for CONFIG_ERROR. */
  errorField?: string;
  tagCount: number;
  checkedAt: string;
  latencyMs: number;
  /** English summary for logs and old clients; the UI translates `status`. */
  message: string;
  modbus: {
    /** host:port/unit or path/unit the test used; a different one makes the result obsolete. */
    endpointKey: string | null;
    tcp: { ok: boolean; latencyMs?: number };
    probe: ModbusProbeTarget | null;
    read?: {
      ok: boolean;
      latencyMs: number;
      registers?: number[];
      bits?: boolean[];
      /** Decoded value when the probe was a tag. */
      value?: number | boolean | string | null;
      quality?: string;
    };
  };
}

export interface ModbusReadResult {
  datasourceId: string;
  status: 'OK' | ModbusError['code'];
  errorCode?: ModbusError['code'];
  exceptionCode?: number;
  exceptionName?: string;
  errorField?: string;
  area: ModbusArea;
  offset: number;
  quantity: number;
  registers?: number[];
  bits?: boolean[];
  decoded?: DecodedPoint;
  quality: string;
  /** When the backend received the data (or gave up), ISO 8601. */
  timestamp: string;
  latencyMs: number;
}

type DatasourceRow = {
  id: string;
  name: string;
  type: string;
  config: Prisma.JsonValue;
  _count: { tags: number };
};

const MESSAGES: Record<ModbusTestStatus, string> = {
  READ_OK: 'Modbus read succeeded',
  TCP_OK: 'TCP connection opened; no register was read',
  MODBUS_EXCEPTION: 'The PLC answered with a Modbus exception',
  TIMEOUT: 'The PLC did not answer in time',
  CONNECTION_REFUSED: 'The PLC refused the TCP connection',
  HOST_UNREACHABLE: 'The PLC host is unreachable',
  CONNECTION_CLOSED: 'The PLC closed the connection',
  INVALID_RESPONSE: 'The PLC answered with an invalid Modbus response',
  CONFIG_ERROR: 'The connection settings are invalid',
  HOST_NOT_ALLOWED: 'The backend is not allowed to connect to this host',
  PORT_NOT_ALLOWED: 'The backend is not allowed to open this serial port',
  PORT_NOT_FOUND: 'The serial port does not exist',
  PORT_BUSY: 'The serial port is in use or not accessible',
  BUSY: 'Too many requests are waiting for this PLC',
  NETWORK_ERROR: 'Network error',
};

/** Connection tests and manual reads of Modbus (TCP and RTU) datasources. */
@Injectable()
export class ModbusService {
  /** Tests in progress per datasource; a second request waits for the same one. */
  private readonly tests = new Map<string, Promise<ModbusTestResult>>();
  private readonly lastTestAt = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly client: ModbusClientService,
  ) {}

  /**
   * Tests a connection: TCP first, then a Modbus read of the requested tag or
   * range, or of the connection's first tag. Never reads an address nobody
   * asked for: without tags and without a probe only TCP is checked.
   */
  test(
    datasource: DatasourceRow,
    dto: TestConnectionDto = {},
  ): Promise<ModbusTestResult> {
    const key = `${datasource.id}\n${JSON.stringify(dto)}`;
    const running = this.tests.get(key);
    if (running) return running;
    const now = Date.now();
    const last = this.lastTestAt.get(datasource.id) ?? 0;
    if (now - last < MODBUS_TEST_MIN_INTERVAL_MS)
      return Promise.reject(
        new HttpException(
          {
            message: 'Wait a moment before testing this connection again',
            code: 'MODBUS_TEST_RATE_LIMITED',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        ),
      );
    this.lastTestAt.set(datasource.id, now);
    const test = this.runTest(datasource, dto).finally(() =>
      this.tests.delete(key),
    );
    this.tests.set(key, test);
    return test;
  }

  /** Direct operator write; no tag is created and writes are never retried. */
  async write(
    datasource: Pick<DatasourceRow, 'id' | 'type' | 'config'>,
    dto: ModbusWriteDto,
  ) {
    this.assertModbus(datasource.type);
    const { point } = this.readRequest(dto);
    if (!point || !['number', 'boolean', 'string'].includes(typeof dto.value))
      throw new BadRequestException(
        'A data type and primitive value are required',
      );
    try {
      const payload = encodeModbusWrite(point, dto.value);
      const result = await this.client.write(
        normalizeModbusConfig(datasource.config, datasource.type),
        payload,
      );
      return { datasourceId: datasource.id, status: 'OK' as const, ...result };
    } catch (error) {
      if (
        error instanceof ModbusValueError ||
        error instanceof ModbusConfigError
      )
        throw new BadRequestException({
          message: error.message,
          code: 'MODBUS_INVALID_REQUEST',
        });
      if (error instanceof ModbusError)
        throw new HttpException(
          { message: error.message, code: error.code },
          HttpStatus.CONFLICT,
        );
      throw error;
    }
  }

  /** Reads an address range (optionally decoded) of a connection without tags. */
  async read(
    datasource: Pick<DatasourceRow, 'id' | 'type' | 'config'>,
    dto: ModbusReadDto,
  ): Promise<ModbusReadResult> {
    this.assertModbus(datasource.type);
    const { request, point } = this.readRequest(dto);
    const base = {
      datasourceId: datasource.id,
      area: request.area,
      offset: request.offset,
      quantity: request.quantity,
    };
    const start = Date.now();
    let config: ModbusConnectionConfig;
    try {
      config = normalizeModbusConfig(datasource.config, datasource.type);
    } catch (error) {
      return {
        ...base,
        ...this.failure(new ModbusError('CONFIG_ERROR')),
        errorField:
          error instanceof ModbusConfigError ? error.field : undefined,
        quality: MODBUS_QUALITY.configError,
        timestamp: new Date().toISOString(),
        latencyMs: 0,
      };
    }
    try {
      const raw = await this.client.read(config, request, {
        ignoreBackoff: true,
      });
      const decoded = point
        ? decodePoint(point, raw, request.offset)
        : undefined;
      return {
        ...base,
        status: 'OK',
        registers: raw.registers,
        bits: raw.bits,
        decoded,
        quality: decoded?.quality ?? MODBUS_QUALITY.good,
        timestamp: new Date(raw.readAt).toISOString(),
        latencyMs: raw.latencyMs,
      };
    } catch (error) {
      const failure =
        error instanceof ModbusError ? error : new ModbusError('NETWORK_ERROR');
      return {
        ...base,
        ...this.failure(failure),
        quality: MODBUS_QUALITY.noCommunication,
        timestamp: new Date().toISOString(),
        latencyMs: Date.now() - start,
      };
    }
  }

  private failure(error: ModbusError) {
    return {
      status: error.code,
      errorCode: error.code,
      exceptionCode: error.exceptionCode,
      exceptionName: error.exceptionName,
    };
  }

  private assertModbus(type: string): void {
    if (!isModbusType(type))
      throw new BadRequestException(
        'Modbus reading is available only for Modbus datasources',
      );
  }

  /** Validated request; `point` when the value must be decoded. */
  private readRequest(dto: ModbusReadDto): {
    request: ModbusReadRequest;
    point?: ModbusPoint;
  } {
    const area = dto.area;
    try {
      if (dto.dataType) {
        assertModbusPoint({ area, offset: dto.offset }, dto.dataType);
        const width = modbusWidth(dto.dataType);
        if (dto.quantity !== undefined && dto.quantity !== width)
          throw new ModbusAddressError(
            'quantity',
            `A ${dto.dataType} reads ${width} ${width === 1 ? 'register' : 'registers'}`,
          );
        const decoding = normalizeModbusDecoding(dto, dto.dataType);
        return {
          request: { area, offset: dto.offset, quantity: width },
          point: {
            area,
            offset: dto.offset,
            dataType: dto.dataType,
            ...decoding,
          },
        };
      }
    } catch (error) {
      if (error instanceof ModbusAddressError)
        throw new BadRequestException({
          message: error.message,
          code: 'MODBUS_INVALID_REQUEST',
          field: error.field,
        });
      throw error;
    }
    if (dto.quantity === undefined)
      throw new BadRequestException({
        message: 'quantity is required without dataType',
        code: 'MODBUS_INVALID_REQUEST',
        field: 'quantity',
      });
    this.assertRange(area, dto.offset, dto.quantity);
    return { request: { area, offset: dto.offset, quantity: dto.quantity } };
  }

  private assertRange(area: ModbusArea, offset: number, quantity: number) {
    const limit = isBitArea(area)
      ? MODBUS_READ_MAX_BITS
      : MODBUS_READ_MAX_REGISTERS;
    if (quantity < 1 || quantity > limit)
      throw new BadRequestException({
        message: `quantity must be from 1 to ${limit} for ${area}`,
        code: 'MODBUS_INVALID_REQUEST',
        field: 'quantity',
      });
    if (offset + quantity - 1 > MODBUS_MAX_ADDRESS)
      throw new BadRequestException({
        message: `The range ends past address ${MODBUS_MAX_ADDRESS}`,
        code: 'MODBUS_INVALID_REQUEST',
        field: 'quantity',
      });
  }

  /** The tag or range to read; null when there is nothing to read. */
  private async probeTarget(
    datasourceId: string,
    dto: TestConnectionDto,
  ): Promise<{ target: ModbusProbeTarget; point?: ModbusPoint } | null> {
    if (dto.probe) {
      const quantity = dto.probe.quantity ?? 1;
      this.assertRange(dto.probe.area, dto.probe.offset, quantity);
      return {
        target: {
          source: 'ADDRESS',
          area: dto.probe.area,
          offset: dto.probe.offset,
          quantity,
        },
      };
    }
    const tags = await this.prisma.tag.findMany({
      where: { datasourceId, ...(dto.tagId ? { id: dto.tagId } : {}) },
      select: {
        id: true,
        name: true,
        address: true,
        dataType: true,
        config: true,
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      take: dto.tagId ? 1 : 20,
    });
    if (dto.tagId && !tags.length)
      throw new BadRequestException({
        message: 'The tag does not belong to this connection',
        code: 'MODBUS_INVALID_REQUEST',
        field: 'tagId',
      });
    for (const tag of tags) {
      let point: ModbusPoint;
      try {
        point = modbusPointOf(tag);
      } catch {
        if (dto.tagId)
          throw new BadRequestException({
            message: 'The tag has no valid Modbus address',
            code: 'MODBUS_INVALID_REQUEST',
            field: 'tagId',
          });
        continue;
      }
      return {
        target: {
          source: 'TAG',
          tagId: tag.id,
          tagName: tag.name,
          area: point.area,
          offset: point.offset,
          quantity: modbusWidth(point.dataType),
        },
        point,
      };
    }
    return null;
  }

  private async runTest(
    datasource: DatasourceRow,
    dto: TestConnectionDto,
  ): Promise<ModbusTestResult> {
    const checkedAt = new Date().toISOString();
    const start = Date.now();
    const base = {
      datasourceId: datasource.id,
      name: datasource.name,
      type: datasource.type.trim().toUpperCase() as ModbusTestResult['type'],
      supported: true as const,
      tagCount: datasource._count.tags,
      checkedAt,
    };
    let config: ModbusConnectionConfig;
    try {
      config = normalizeModbusConfig(datasource.config, datasource.type);
    } catch (error) {
      return {
        ...base,
        connected: false,
        status: 'CONFIG_ERROR',
        errorCode: 'CONFIG_ERROR',
        errorField: error instanceof ModbusConfigError ? error.field : 'config',
        latencyMs: 0,
        message: MESSAGES.CONFIG_ERROR,
        modbus: { endpointKey: null, tcp: { ok: false }, probe: null },
      };
    }
    const endpointKey = modbusAddressLabel(config);
    const probe = await this.probeTarget(datasource.id, dto);
    const done = (
      fields: Pick<ModbusTestResult, 'connected' | 'status'> &
        Partial<ModbusTestResult>,
      modbus: Omit<ModbusTestResult['modbus'], 'endpointKey' | 'probe'>,
    ): ModbusTestResult => ({
      ...base,
      latencyMs: Date.now() - start,
      message: MESSAGES[fields.status],
      ...fields,
      modbus: { endpointKey, probe: probe?.target ?? null, ...modbus },
    });

    let result;
    try {
      result = await this.client.probe(config, probe?.target);
    } catch (error) {
      const failure =
        error instanceof ModbusError ? error : new ModbusError('NETWORK_ERROR');
      return done(
        {
          connected: false,
          status: failure.code as ModbusTestStatus,
          errorCode: failure.code,
        },
        { tcp: { ok: false } },
      );
    }
    if (!result.tcp.ok) {
      const failure = result.tcp.error ?? new ModbusError('NETWORK_ERROR');
      return done(
        {
          connected: false,
          status: failure.code as ModbusTestStatus,
          errorCode: failure.code,
        },
        { tcp: { ok: false } },
      );
    }
    const tcp = { ok: true, latencyMs: result.tcp.latencyMs };
    if (!result.read)
      return done({ connected: true, status: 'TCP_OK' }, { tcp });
    if (!result.read.ok) {
      const failure = result.read.error;
      return done(
        {
          connected: true,
          status: failure.code as ModbusTestStatus,
          errorCode: failure.code,
          exceptionCode: failure.exceptionCode,
          exceptionName: failure.exceptionName,
        },
        { tcp, read: { ok: false, latencyMs: result.read.latencyMs } },
      );
    }
    const decoded =
      probe?.point && probe.target.source === 'TAG'
        ? decodePoint(probe.point, result.read, probe.target.offset)
        : undefined;
    return done(
      { connected: true, status: 'READ_OK' },
      {
        tcp,
        read: {
          ok: true,
          latencyMs: result.read.latencyMs,
          registers: result.read.registers,
          bits: result.read.bits,
          value: decoded?.value,
          quality: decoded?.quality ?? MODBUS_QUALITY.good,
        },
      },
    );
  }
}
