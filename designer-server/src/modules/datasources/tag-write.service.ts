import {
  BadGatewayException,
  BadRequestException,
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
  variableNameKey,
  variableValueKey,
  VariableValueError,
} from './internal/internal-variable';
import { InternalVariableStore } from './internal/internal-variable-store.service';
import { ModbusAddressError, modbusPointOf } from './modbus/modbus-address';
import { ModbusClientService } from './modbus/modbus-client.service';
import {
  ModbusConfigError,
  normalizeModbusConfig,
} from './modbus/modbus-config';
import { encodeModbusWrite, ModbusValueError } from './modbus/modbus-encoder';
import { modbusErrorMessage, toModbusError } from './modbus/modbus-errors';
import { MODBUS_TCP_TYPE } from './modbus/modbus.constants';
import {
  MqttClientService,
  MqttHostNotAllowedError,
} from './mqtt/mqtt-client.service';
import { MqttConfigError, normalizeMqttConfig } from './mqtt/mqtt-config';
import { encodeMqttWrite, MqttValueError } from './mqtt/mqtt-payload';
import { mqttPointOf, MqttTagError } from './mqtt/mqtt-tag';
import { MQTT_TYPE } from './mqtt/mqtt.constants';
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

/** Tag access values that allow writing from widgets. */
const WRITABLE_ACCESS = new Set(['WRITE', 'READ_WRITE']);

/**
 * Writes a value to the PLC point of one tag (widget write actions and
 * WRITE/TWO_WAY bindings): an OPC UA node, or a Modbus TCP coil / holding
 * register. Only tags marked writable can be written, and the
 * same designer/runtime connection rule as reading applies.
 */
@Injectable()
export class TagWriteService {
  private readonly logger = new Logger(TagWriteService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly opcUaClient: OpcUaClientService,
    @Optional() private readonly releases?: ReleasesService,
    @Optional() private readonly store?: TagValueStore,
    @Optional() private readonly variables?: InternalVariableStore,
    @Optional() private readonly modbus?: ModbusClientService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly mqtt?: MqttClientService,
  ) {}

  /** ID of the project's internal variable called `name`, or 404. */
  async variableId(projectId: string, name: string): Promise<string> {
    const key = variableNameKey(name);
    const tags = await this.prisma.tag.findMany({
      where: {
        projectId,
        externalId: key,
        datasource: { type: INTERNAL_TYPE },
      },
      select: { id: true },
      take: 1,
    });
    if (!tags.length) throw new NotFoundException(`Variable ${name} not found`);
    return tags[0].id;
  }

  /** Writes an internal variable by name (scripts). */
  async writeVariable(
    projectId: string,
    write: VariableWrite,
    userId?: string,
  ): Promise<TagWriteResult> {
    const tagId = await this.variableId(projectId, write.name);
    return this.write(
      projectId,
      { tagId, value: write.value, consumer: write.consumer },
      userId,
    );
  }

  async write(
    projectId: string,
    dto: WriteTagValueDto,
    userId?: string,
  ): Promise<TagWriteResult> {
    const tag = await this.prisma.tag.findFirst({
      where: { id: dto.tagId, projectId },
      select: {
        id: true,
        address: true,
        access: true,
        dataType: true,
        config: true,
        datasourceId: true,
        datasource: { select: { type: true, config: true } },
        project: { select: { status: true } },
      },
    });
    if (!tag) throw new NotFoundException('Tag not found');
    if (!WRITABLE_ACCESS.has(tag.access.trim().toUpperCase()))
      throw new ForbiddenException('Tag is read-only');
    const consumer = dto.consumer ?? 'runtime';
    if (tag.datasource.type.trim().toUpperCase() === INTERNAL_TYPE)
      return this.writeInternal(projectId, tag, dto.value, consumer, userId);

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

    const type = tag.datasource.type.trim().toUpperCase();
    if (type !== 'OPC_UA' && type !== MODBUS_TCP_TYPE && type !== MQTT_TYPE)
      throw new BadRequestException(
        'Only OPC UA, Modbus TCP and MQTT tags can be written',
      );
    const blocked = connectionBlocked(consumer, tag.project.status);
    if (blocked) throw new ConflictException(blocked);
    // Runtime writes are limited to tags the active release writes (write
    // actions and write bindings); a client cannot write arbitrary tags.
    if (consumer === 'runtime' && this.releases) {
      const writable = await this.releases.writableTagIds(projectId);
      if (!writable.has(tag.id))
        throw new ForbiddenException(
          'The published screens do not write this tag',
        );
    }

    const status =
      type === MODBUS_TCP_TYPE
        ? await this.writeModbus(tag, value)
        : type === MQTT_TYPE
          ? await this.writeMqtt(tag, value)
          : await this.opcUaClient.write(
              this.opcUaClient.parseConfig(tag.datasource.config),
              tag.address,
              value,
            );
    // Audit trail of PLC writes.
    this.logger.log(
      `Tag write project=${projectId} tag=${tag.id} user=${userId ?? 'unknown'} status=${status}`,
    );
    this.audit?.log({
      action: 'tag.write',
      projectId,
      userId,
      target: tag.id,
      detail: { value, status, consumer, address: tag.address },
    });
    if (status !== 'Good')
      throw new ConflictException(
        `OPC UA server rejected the write: ${status}`,
      );
    return { tagId: tag.id, status, timestamp: new Date().toISOString() };
  }

  /**
   * Encodes the value for a Modbus tag (data type, byte order, scale) and
   * writes the coil or holding registers. Returns "Good"; a PLC exception is
   * a 409, a communication failure a 502.
   */
  private async writeModbus(
    tag: {
      address: string;
      dataType: string;
      config: unknown;
      datasource: { config: unknown };
    },
    value: string | number | boolean,
  ): Promise<string> {
    if (!this.modbus)
      throw new BadRequestException('Modbus TCP writes are not available');
    let config: ReturnType<typeof normalizeModbusConfig>;
    let payload: ReturnType<typeof encodeModbusWrite>;
    try {
      config = normalizeModbusConfig(tag.datasource.config);
      payload = encodeModbusWrite(modbusPointOf(tag), value);
    } catch (error) {
      if (
        error instanceof ModbusValueError ||
        error instanceof ModbusAddressError ||
        error instanceof ModbusConfigError
      )
        throw new BadRequestException(error.message);
      throw error;
    }
    try {
      await this.modbus.write(config, payload);
      return 'Good';
    } catch (error) {
      const failure = toModbusError(error);
      if (failure.code === 'MODBUS_EXCEPTION')
        throw new ConflictException({
          message: `Modbus PLC rejected the write: ${failure.exceptionName}`,
          code: 'MODBUS_EXCEPTION',
          exceptionCode: failure.exceptionCode,
        });
      if (failure.code === 'HOST_NOT_ALLOWED')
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

  /**
   * Publishes the value to the tag's write topic (its topic when none is
   * set). Returns "Good" once the broker accepted it; an unreachable broker
   * is a 502.
   */
  private async writeMqtt(
    tag: {
      address: string;
      dataType: string;
      config: unknown;
      datasource: { config: unknown };
    },
    value: string | number | boolean,
  ): Promise<string> {
    if (!this.mqtt)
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
      await this.mqtt.publish(
        config,
        point.writeTopic ?? point.topic,
        payload,
        {
          retain: point.retain,
        },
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

  /**
   * Stores the value of an internal variable and pushes it to watchers at
   * once. Runtime writes are not limited to tags written by widgets, because
   * scripts write variables; the runtime controller still checks the role.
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
  ): Promise<TagWriteResult> {
    let value: unknown;
    try {
      value = coerceVariableValue(tag.dataType, raw);
    } catch (error) {
      if (error instanceof VariableValueError)
        throw new BadRequestException(error.message);
      throw error;
    }
    const blocked = connectionBlocked(consumer, tag.project.status);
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
