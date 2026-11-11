import {
  BadRequestException,
  HttpException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../../database/prisma.service';
import { ReleasesService } from '../hmi/releases.service';
import { TagValueConsumer } from './dto/read-tag-values.dto';
import { WriteTagValueDto } from './dto/write-tag-value.dto';
import {
  coerceVariableValue,
  INTERNAL_TYPE,
  isClientOnlyVariable,
  SESSION_VARIABLE_CLIENT_ONLY,
  variableNameKey,
  variableValueKey,
  VariableValueError,
} from './internal/internal-variable';
import { InternalVariableStore } from './internal/internal-variable-store.service';
import type {
  DatasourceDriver,
  DriverWriteValue,
} from './drivers/datasource-driver';
import { DatasourceDrivers } from './drivers/datasource-drivers';
import { ModbusClientService } from './modbus/modbus-client.service';
import { MqttClientService } from './mqtt/mqtt-client.service';
import { OpcUaClientService } from './opc-ua-client.service';
import { TagValueStore } from './tag-value-store.service';
import { connectionBlocked } from './tag-values.service';

export interface TagWriteResult {
  tagId: string;
  /** Status of the write: the OPC UA status name ("Good"), "Good" for Modbus. */
  status: string;
  timestamp: string;
}

export interface VariableWrite {
  /** Variable name (case-insensitive). */
  name: string;
  value: unknown;
  consumer?: TagValueConsumer;
}

/** Result of one tag of a multi-write; `error` when it was not written. */
export interface TagWriteManyResult {
  tagId: string;
  status: string;
  timestamp?: string;
  error?: string;
}

interface WriteTag {
  id: string;
  address: string;
  access: string;
  dataType: string;
  config: unknown;
  datasourceId: string;
  datasource: { type: string; config: unknown };
  project: { status: string };
}

interface DeviceWrite {
  internal: false;
  tag: WriteTag;
  value: DriverWriteValue;
  driver: DatasourceDriver;
  consumer: TagValueConsumer;
}

type PreparedWrite =
  | DeviceWrite
  | { internal: true; tag: WriteTag; consumer: TagValueConsumer }
  | { error: Error };

/** Error code (or message) of a failed write, for a multi-write result. */
function failureStatus(error: unknown): string {
  const response =
    error instanceof HttpException ? error.getResponse() : undefined;
  if (response && typeof response === 'object' && 'code' in response)
    return String((response as { code: unknown }).code);
  return error instanceof Error ? error.message : 'WRITE_FAILED';
}

function failure(error: unknown): { status: string; error: string } {
  const status = failureStatus(error);
  return { status, error: error instanceof Error ? error.message : status };
}

/**
 * Server-side writer: the project's startup script. Its writes are not
 * limited to the tags the published screens write.
 */
export interface TagWriteOptions {
  /**
   * `http-api`: a REST API function saving its answer (e.g. a login token)
   * into internal variables. Variables are not a device connection, so this
   * write is allowed whether or not the project is running.
   */
  source?: 'startup-script' | 'http-api';
}

/** Tag access values that allow writing from widgets. */
const WRITABLE_ACCESS = new Set(['WRITE', 'READ_WRITE']);

/**
 * Writes a value to the PLC point of one tag (widget write actions and
 * WRITE/TWO_WAY bindings) through the driver of its protocol: an OPC UA
 * node, a Modbus coil / holding register, an MQTT topic. Only tags marked
 * writable can be written, and the
 * same designer/runtime connection rule as reading applies.
 */
@Injectable()
export class TagWriteService {
  private readonly logger = new Logger(TagWriteService.name);
  private readonly drivers: DatasourceDrivers;

  constructor(
    private readonly prisma: PrismaService,
    opcUaClient: OpcUaClientService,
    @Optional() private readonly releases?: ReleasesService,
    @Optional() private readonly store?: TagValueStore,
    @Optional() private readonly variables?: InternalVariableStore,
    @Optional() modbus?: ModbusClientService,
    @Optional() private readonly audit?: AuditService,
    @Optional() mqtt?: MqttClientService,
    @Optional() drivers?: DatasourceDrivers,
  ) {
    this.drivers =
      drivers ??
      new DatasourceDrivers({
        opcUa: opcUaClient,
        modbus,
        mqtt,
        variables,
      });
  }

  /** ID of the project's internal variable called `name`, or 404. */
  async variableId(projectId: string, name: string): Promise<string> {
    const key = variableNameKey(name);
    const tags = await this.prisma.tag.findMany({
      where: {
        projectId,
        externalId: key,
        datasource: { type: INTERNAL_TYPE },
      },
      select: { id: true, config: true },
      take: 1,
    });
    if (!tags.length) throw new NotFoundException(`Variable ${name} not found`);
    // A session variable's value lives in the client; the server cannot serve it.
    if (isClientOnlyVariable(INTERNAL_TYPE, tags[0].config))
      throw new BadRequestException(SESSION_VARIABLE_CLIENT_ONLY);
    return tags[0].id;
  }

  /** Refuses a session variable: its value is not on the server (400). */
  async assertServerTag(projectId: string, tagId: string): Promise<void> {
    const tag = await this.prisma.tag.findFirst({
      where: { id: tagId, projectId },
      select: { config: true, datasource: { select: { type: true } } },
    });
    if (tag && isClientOnlyVariable(tag.datasource.type, tag.config))
      throw new BadRequestException(SESSION_VARIABLE_CLIENT_ONLY);
  }

  /** Writes an internal variable by name (scripts). */
  async writeVariable(
    projectId: string,
    write: VariableWrite,
    userId?: string,
    options: TagWriteOptions = {},
  ): Promise<TagWriteResult> {
    const tagId = await this.variableId(projectId, write.name);
    return this.write(
      projectId,
      { tagId, value: write.value, consumer: write.consumer },
      userId,
      options,
    );
  }

  async write(
    projectId: string,
    dto: WriteTagValueDto,
    userId?: string,
    options: TagWriteOptions = {},
  ): Promise<TagWriteResult> {
    const prepared = await this.prepare(projectId, [dto], options);
    const write = prepared[0];
    if ('error' in write) throw write.error;
    if (write.internal)
      return this.writeInternal(
        projectId,
        write.tag,
        dto.value,
        write.consumer,
        userId,
        options.source,
      );
    const status = await write.driver.write!(write.tag, write.value);
    this.audited(projectId, userId, write, status, options.source);
    if (status !== 'Good')
      throw new ConflictException(
        `OPC UA server rejected the write: ${status}`,
      );
    return { tagId: write.tag.id, status, timestamp: new Date().toISOString() };
  }

  /**
   * Writes several tags of the project at once (same rules as write()).
   * Writes to one connection go together, so the driver can merge them
   * (Modbus: adjacent holding registers in one request). Every tag gets its
   * own result; one failure does not stop the others.
   */
  async writeMany(
    projectId: string,
    dtos: WriteTagValueDto[],
    userId?: string,
  ): Promise<TagWriteManyResult[]> {
    const prepared = await this.prepare(projectId, dtos);
    const results: TagWriteManyResult[] = new Array(dtos.length);
    const groups = new Map<string, number[]>();
    for (const [index, write] of prepared.entries()) {
      const tagId = dtos[index].tagId;
      if ('error' in write) {
        results[index] = { tagId, ...failure(write.error) };
        continue;
      }
      if (write.internal) {
        results[index] = await this.writeInternal(
          projectId,
          write.tag,
          dtos[index].value,
          write.consumer,
          userId,
        ).catch((error: unknown) => ({ tagId, ...failure(error) }));
        continue;
      }
      groups.set(write.tag.datasourceId, [
        ...(groups.get(write.tag.datasourceId) ?? []),
        index,
      ]);
    }
    for (const indexes of groups.values()) {
      const writes = indexes.map((index) => prepared[index] as DeviceWrite);
      const driver = writes[0].driver;
      const statuses = driver.writeMany
        ? await driver.writeMany(
            writes.map(({ tag, value }) => ({ tag, value })),
          )
        : await Promise.all(
            writes.map(({ tag, value }) =>
              driver.write!(tag, value).catch((error: unknown) =>
                failureStatus(error),
              ),
            ),
          );
      const timestamp = new Date().toISOString();
      indexes.forEach((index, position) => {
        const status = statuses[position];
        this.audited(projectId, userId, writes[position], status);
        results[index] = {
          tagId: writes[position].tag.id,
          status,
          timestamp,
          ...(status === 'Good' ? {} : { error: status }),
        };
      });
    }
    return results;
  }

  /**
   * Loads and checks the tags of the writes: writable, a scalar value, a
   * protocol that can be written, the designer/runtime connection rule and,
   * at runtime, a tag the active release writes. Problems are returned per
   * write, not thrown.
   */
  private async prepare(
    projectId: string,
    dtos: WriteTagValueDto[],
    options: TagWriteOptions = {},
  ): Promise<PreparedWrite[]> {
    const ids = [...new Set(dtos.map((dto) => dto.tagId))];
    const select = {
      id: true,
      address: true,
      access: true,
      dataType: true,
      config: true,
      datasourceId: true,
      datasource: { select: { type: true, config: true } },
      project: { select: { status: true } },
    } as const;
    // A single write (the common case) reads its one tag.
    const rows =
      ids.length === 1
        ? [
            await this.prisma.tag.findFirst({
              where: { id: ids[0], projectId },
              select,
            }),
          ].filter((row) => row !== null)
        : await this.prisma.tag.findMany({
            where: { id: { in: ids }, projectId },
            select,
          });
    const tags = new Map(rows.map((tag) => [tag.id, tag]));
    let releaseWritable: Set<string> | undefined;
    const prepared: PreparedWrite[] = [];
    for (const dto of dtos) {
      try {
        const tag = tags.get(dto.tagId);
        if (!tag) throw new NotFoundException('Tag not found');
        if (!WRITABLE_ACCESS.has(tag.access.trim().toUpperCase()))
          throw new ForbiddenException('Tag is read-only');
        const consumer = dto.consumer ?? 'runtime';
        if (tag.datasource.type.trim().toUpperCase() === INTERNAL_TYPE) {
          if (isClientOnlyVariable(tag.datasource.type, tag.config))
            throw new BadRequestException(SESSION_VARIABLE_CLIENT_ONLY);
          prepared.push({ internal: true, tag, consumer });
          continue;
        }
        const value = dto.value;
        if (
          typeof value !== 'number' &&
          typeof value !== 'boolean' &&
          typeof value !== 'string'
        )
          throw new BadRequestException(
            'value must be a number, boolean or string',
          );
        if (typeof value === 'string' && value.length > 4096)
          throw new BadRequestException('value is too long');
        const driver = this.drivers.for(tag.datasource.type);
        if (!driver?.write)
          throw new BadRequestException(
            'Only OPC UA, Modbus and MQTT tags can be written',
          );
        const blocked = connectionBlocked(consumer, tag.project.status);
        if (blocked) throw new ConflictException(blocked);
        // Runtime writes are limited to tags the active release writes (write
        // actions and write bindings); a client cannot write arbitrary tags.
        if (consumer === 'runtime' && !options.source && this.releases) {
          releaseWritable ??= await this.releases.writableTagIds(projectId);
          if (!releaseWritable.has(tag.id))
            throw new ForbiddenException(
              'The published screens do not write this tag',
            );
        }
        prepared.push({ internal: false, tag, value, driver, consumer });
      } catch (error) {
        prepared.push({ error: error as Error });
      }
    }
    return prepared;
  }

  /** Audit trail of PLC writes. */
  private audited(
    projectId: string,
    userId: string | undefined,
    write: DeviceWrite,
    status: string,
    source?: TagWriteOptions['source'],
  ): void {
    this.logger.log(
      `Tag write project=${projectId} tag=${write.tag.id} user=${userId ?? source ?? 'unknown'} status=${status}`,
    );
    this.audit?.log({
      action: 'tag.write',
      projectId,
      userId,
      target: write.tag.id,
      detail: {
        value: write.value,
        status,
        consumer: write.consumer,
        address: write.tag.address,
        ...(source ? { source } : {}),
      },
    });
  }

  /**
   * Stores the value of an internal variable and pushes it to watchers at
   * once. Runtime writes are not limited to tags written by widgets, because
   * scripts write variables; the runtime controller checks the active release.
   */
  private async writeInternal(
    projectId: string,
    tag: {
      id: string;
      dataType: string;
      datasourceId: string;
      project: { status: string };
    },
    raw: unknown,
    consumer: TagValueConsumer,
    userId?: string,
    source?: TagWriteOptions['source'],
  ): Promise<TagWriteResult> {
    let value: unknown;
    try {
      value = coerceVariableValue(tag.dataType, raw);
    } catch (error) {
      if (error instanceof VariableValueError)
        throw new BadRequestException(error.message);
      throw error;
    }
    const blocked =
      source === 'http-api'
        ? undefined
        : connectionBlocked(consumer, tag.project.status);
    if (blocked) throw new ConflictException(blocked);
    const now = Date.now();
    const timestamp = new Date(now).toISOString();
    const stored = { value, quality: 'Good', timestamp, readAt: now };
    const key = variableValueKey(tag.id);
    await this.variables?.write(tag.datasourceId, key, stored);
    await this.store?.write(tag.datasourceId, new Map([[key, stored]]));
    this.logger.debug(
      `Variable write project=${projectId} tag=${tag.id} user=${userId ?? 'unknown'}`,
    );
    return { tagId: tag.id, status: 'Good', timestamp };
  }
}
