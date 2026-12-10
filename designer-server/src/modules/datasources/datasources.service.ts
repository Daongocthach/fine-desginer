import type { ModbusWriteDto } from './dto/modbus-write.dto';
import { AuditService } from '../audit/audit.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  mergeDatasourceConfig,
  redactDatasourceConfig,
} from '../../common/security/datasource-config';
import { PrismaService } from '../../database/prisma.service';
import { assertDatabaseQueryConnection } from './database-query-connection';
import { CreateDatasourceDto } from './dto/create-datasource.dto';
import type { ModbusReadDto } from './dto/modbus-read.dto';
import type { TestConnectionDto } from './dto/test-connection.dto';
import { UpdateDatasourceDto } from './dto/update-datasource.dto';
import type { ConnectionTestResult } from './drivers/datasource-driver';
import { DatasourceDrivers } from './drivers/datasource-drivers';
import { urlEndpointKey } from './drivers/endpoint-key';
import { assertHttpApiNameFree } from './http-api/http-api-name';
import { connectionNameKey } from './connection-name';
import { OPC_UA_TYPE } from './drivers/opc-ua.driver';
import { ModbusClientService } from './modbus/modbus-client.service';
import { InternalVariableStore } from './internal/internal-variable-store.service';
import { ModbusService } from './modbus/modbus.service';
import { MqttClientService } from './mqtt/mqtt-client.service';
import { OpcUaClientService } from './opc-ua-client.service';
import { TagValueCollector } from './tag-value-collector.service';
import { TagMetadataCache } from './tag-metadata-cache.service';
import { TagValueStore } from './tag-value-store.service';

export interface UsageProject {
  id: string;
  name: string;
  status: string;
  published: boolean;
  tagCount: number;
  bindingCount: number;
}
@Injectable()
export class DatasourcesService {
  private readonly logger = new Logger(DatasourcesService.name);
  private readonly drivers: DatasourceDrivers;
  constructor(
    private readonly prisma: PrismaService,
    private readonly opcUaClient: OpcUaClientService,
    @Optional() private readonly tagValues?: TagValueStore,
    @Optional() private readonly tagMetadata?: TagMetadataCache,
    @Optional() private readonly modbus?: ModbusService,
    @Optional() modbusClient?: ModbusClientService,
    @Optional() private readonly collector?: TagValueCollector,
    @Optional() private readonly variables?: InternalVariableStore,
    @Optional() private readonly audit?: AuditService,
    @Optional() mqttClient?: MqttClientService,
    @Optional() drivers?: DatasourceDrivers,
  ) {
    this.drivers =
      drivers ??
      new DatasourceDrivers({
        opcUa: opcUaClient,
        modbus: modbusClient,
        modbusService: modbus,
        mqtt: mqttClient,
        variables,
      });
  }
  /** Connections of one project, with how many tags use each. */
  async findAll(projectId: string) {
    await this.assertProject(projectId);
    const datasources = await this.prisma.datasource.findMany({
      where: { projectId },
      include: { _count: { select: { tags: true } } },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return datasources.map((datasource) => this.toResponse(datasource));
  }
  async findHttpApi(projectId: string, name: string) {
    await this.assertProject(projectId);
    const datasource = await this.prisma.datasource.findFirst({
      where: { projectId, type: 'HTTP_API', name },
    });
    if (!datasource) {
      throw new NotFoundException(`HTTP API "${name}" not found`);
    }
    return datasource;
  }
  async create(projectId: string, dto: CreateDatasourceDto) {
    await this.assertProject(projectId);
    const name = dto.name.trim();
    const type = this.normalizeType(dto.type);
    this.assertDriverEnabled(type);
    const config = this.protocolConfig(type, dto.config ?? {});
    await assertDatabaseQueryConnection(this.prisma, projectId, type, config);
    await this.assertConnectionUnique(projectId, name, type, config);

    const created = await this.prisma.datasource.create({
      data: {
        projectId,
        name,
        externalId: dto.externalId.trim(),
        type,
        config: config as Prisma.InputJsonValue,
      },
    });
    return this.toResponse(created);
  }
  async findOne(projectId: string, id: string) {
    return this.toResponse(await this.findOwnedRow(projectId, id));
  }
  async update(projectId: string, id: string, dto: UpdateDatasourceDto) {
    const current = await this.findOwnedRow(projectId, id);

    const name = dto.name?.trim() ?? current.name;
    const type = this.normalizeType(dto.type ?? current.type);
    this.assertDriverEnabled(type);
    const driver = this.drivers.for(type);
    const typeChanged = type !== this.normalizeType(current.type);
    // Settings without secrets: the given fields replace the stored ones and
    // the result is validated and normalized as a whole. Settings with
    // secrets keep the stored ones only while the endpoint stays the same, so
    // a changed endpoint can never receive credentials it was not given; the
    // merged result is then validated.
    let config: unknown = current.config;
    let configChanged = dto.config !== undefined;
    if (driver && !driver.configHasSecrets) {
      if (dto.config || typeChanged)
        config = this.protocolConfig(type, {
          ...this.jsonObject(current.config),
          ...(dto.config ?? {}),
        });
      configChanged = JSON.stringify(config) !== JSON.stringify(current.config);
    } else if (dto.config) {
      const merged = this.endpointChanged(type, current.config, dto.config)
        ? dto.config
        : mergeDatasourceConfig(current.config, dto.config);
      config = this.protocolConfig(type, this.jsonObject(merged));
    }
    await this.assertConnectionUnique(projectId, name, type, config, id);
    await assertDatabaseQueryConnection(this.prisma, projectId, type, config);

    const updated = await this.prisma.datasource.update({
      where: { id },
      data: {
        name: dto.name === undefined ? undefined : name,
        externalId: dto.externalId?.trim(),
        type: dto.type === undefined ? undefined : type,
        config: configChanged ? (config as Prisma.InputJsonValue) : undefined,
      },
    });
    if (configChanged || dto.type !== undefined) {
      // Readers of the old settings stop before their values are cleared, so
      // a late answer cannot overwrite the new state.
      await this.collector?.forget(id);
      await this.release(current);
    }
    // Stored values may come from the previous endpoint or type.
    await this.tagValues?.clear(id);
    this.tagMetadata?.invalidate(projectId);
    return this.toResponse(updated);
  }

  /**
   * Deletes a connection of the project. The database cascades the delete to
   * the tags created from it and to the widget bindings on them.
   *
   * Refused while the project is running, since its runtime would lose its
   * data mid-operation. Refused for a published project unless `force` is
   * set, because its published screens would lose their bindings.
   */
  async remove(projectId: string, id: string, force = false) {
    const { projects } = await this.usage(projectId, id);
    const running = projects.filter((project) => project.status === 'RUNNING');
    if (running.length) {
      throw new ConflictException({
        message: `Stop the projects using this connection before deleting it: ${running
          .map((project) => project.name)
          .join(', ')}`,
        code: 'CONNECTION_IN_USE_BY_RUNNING_PROJECT',
        projects: running.map(({ id, name }) => ({ id, name })),
      });
    }
    const published = projects.filter((project) => project.published);
    if (published.length && !force) {
      throw new ConflictException({
        message: `Published projects use this connection: ${published
          .map((project) => project.name)
          .join(', ')}. Confirm with force=true to delete it anyway`,
        code: 'CONNECTION_IN_USE_BY_PUBLISHED_PROJECT',
        projects: published.map(({ id, name }) => ({ id, name })),
      });
    }

    const deleted = await this.prisma.datasource.delete({ where: { id } });
    await this.collector?.forget(id);
    await this.release(deleted);
    await this.tagValues?.clear(id);
    await this.variables?.clear(id);
    this.tagMetadata?.invalidate(projectId);
    return this.toResponse(deleted);
  }

  /**
   * Frees sessions and cached values of connections that were already deleted
   * (e.g. by a project delete cascade). Never throws: the delete is committed.
   */
  async releaseConnections(
    rows: { id: string; type?: string; config: Prisma.JsonValue }[],
    projectId: string,
  ): Promise<void> {
    for (const row of rows) {
      try {
        await this.collector?.forget(row.id);
        await this.release(row);
        await this.tagValues?.clear(row.id);
        await this.variables?.clear(row.id);
      } catch (error) {
        this.logger.warn(
          `Releasing connection ${row.id} failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
    this.tagMetadata?.invalidate(projectId);
  }

  /** What a delete would remove (the owning project's tags and bindings). */
  async usage(projectId: string, id: string) {
    const datasource = await this.findOwned(projectId, id, {
      id: true,
      name: true,
    });

    const tags = await this.prisma.tag.findMany({
      where: { datasourceId: id, projectId },
      select: {
        projectId: true,
        project: {
          select: { name: true, status: true, publishedAt: true },
        },
        _count: { select: { bindings: true } },
      },
    });
    const projects = new Map<string, UsageProject>();
    for (const tag of tags) {
      const entry = projects.get(tag.projectId) ?? {
        id: tag.projectId,
        name: tag.project.name,
        status: tag.project.status,
        published: tag.project.publishedAt !== null,
        tagCount: 0,
        bindingCount: 0,
      };
      entry.tagCount += 1;
      entry.bindingCount += tag._count.bindings;
      projects.set(tag.projectId, entry);
    }
    const list = Array.from(projects.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    return {
      datasourceId: datasource.id,
      name: datasource.name,
      tagCount: tags.length,
      bindingCount: list.reduce((total, p) => total + p.bindingCount, 0),
      projects: list,
    };
  }

  async testConnection(
    projectId: string,
    id: string,
    dto: TestConnectionDto = {},
  ): Promise<ConnectionTestResult> {
    const datasource = await this.findOwned(projectId, id, {
      id: true,
      name: true,
      type: true,
      status: true,
      projectId: true,
      config: true,
      _count: { select: { tags: true } },
    });
    const driver = this.drivers.for(datasource.type);
    if (driver) return driver.test(datasource, dto);
    return {
      datasourceId: datasource.id,
      name: datasource.name,
      type: this.normalizeType(datasource.type),
      connected: false,
      supported: false,
      status: 'UNSUPPORTED',
      tagCount: datasource._count.tags,
      checkedAt: new Date().toISOString(),
      message:
        'PLC connection testing is not available yet. Use datasource type SIMULATOR.',
    };
  }

  async browse(
    projectId: string,
    id: string,
    parentNodeId?: string,
    recursive = false,
    page: {
      offset?: number;
      limit?: number;
      fresherThan?: number;
      search?: string;
    } = {},
  ) {
    const datasource = await this.findOwned(projectId, id, {
      id: true,
      type: true,
      config: true,
    });
    if (this.normalizeType(datasource.type) !== OPC_UA_TYPE) {
      throw new BadRequestException(
        'Node browsing is available only for OPC_UA datasources',
      );
    }

    const config = this.opcUaClient.parseConfig(datasource.config);
    const nodeId = parentNodeId ?? 'ns=0;i=85';
    const search = page.search?.trim();
    if (search) {
      const result = await this.opcUaClient.searchNodes(
        config,
        nodeId,
        search,
        { limit: page.limit, fresherThan: page.fresherThan },
      );
      return {
        datasourceId: datasource.id,
        nodeId,
        parentNodeId: nodeId,
        recursive: true,
        truncated: result.truncated,
        nodes: result.nodes,
        total: result.nodes.length,
        offset: 0,
        nextCursor: null,
      };
    }
    if (recursive) {
      const result = await this.opcUaClient.browse(config, nodeId, true);
      return {
        datasourceId: datasource.id,
        nodeId,
        parentNodeId: nodeId,
        recursive,
        truncated: result.truncated,
        nodes: result.nodes,
        total: result.nodes.length,
        offset: 0,
        nextCursor: null,
      };
    }
    // Direct children are paged, so folders with tens of thousands of nodes
    // can be listed completely (infinite scroll in the browser).
    const result = await this.opcUaClient.browsePage(config, nodeId, page);
    return {
      datasourceId: datasource.id,
      nodeId,
      parentNodeId: nodeId,
      recursive,
      truncated: result.truncated,
      nodes: result.nodes,
      total: result.total,
      offset: result.offset,
      nextCursor: result.nextOffset,
      loadedAt: result.loadedAt,
    };
  }

  /** Current values of OPC UA nodes, read straight from the connection (no tags involved). */
  async readNodes(projectId: string, id: string, nodeIds: string[]) {
    const config = await this.opcUaConfig(projectId, id);
    const values = await this.opcUaClient.read(config, [...new Set(nodeIds)]);
    return {
      datasourceId: id,
      readAt: new Date().toISOString(),
      values,
    };
  }

  async modbusWrite(
    projectId: string,
    id: string,
    dto: ModbusWriteDto,
    userId: string,
  ) {
    const datasource = await this.findOwned(projectId, id, {
      id: true,
      type: true,
      config: true,
      project: { select: { status: true } },
    });
    if (!this.modbus)
      throw new BadRequestException('Modbus writing is not available');
    // Same rule as tag writes from Designer: no writes to the PLC while the
    // project runs on the plant.
    if (datasource.project.status === 'RUNNING')
      throw new ConflictException(
        'Stop the project before writing to the PLC from Designer',
      );
    const result = await this.modbus.write(datasource, dto);
    this.audit?.log({
      action: 'modbus.write',
      projectId,
      userId,
      target: id,
      detail: {
        area: dto.area,
        offset: dto.offset,
        dataType: dto.dataType,
        value: dto.value,
      },
    });
    return result;
  }

  /** Reads Modbus registers or bits of a Modbus connection (no tags involved). */
  async modbusRead(projectId: string, id: string, dto: ModbusReadDto) {
    const datasource = await this.findOwned(projectId, id, {
      id: true,
      type: true,
      config: true,
    });
    if (!this.modbus)
      throw new BadRequestException('Modbus reading is not available');
    return this.modbus.read(datasource, dto);
  }

  /** Connection settings of an OPC UA datasource of the project (404 when missing or foreign, 400 for other protocols). */
  async opcUaConfig(projectId: string, id: string) {
    const datasource = await this.findOwned(projectId, id, {
      id: true,
      type: true,
      config: true,
    });
    if (this.normalizeType(datasource.type) !== OPC_UA_TYPE) {
      throw new BadRequestException(
        'Node reading is available only for OPC_UA datasources',
      );
    }
    return this.opcUaClient.parseConfig(datasource.config);
  }

  /**
   * A connection of the project. A connection of another project is reported
   * as missing (404), so its existence is never revealed.
   */
  private async findOwned<S extends Prisma.DatasourceSelect>(
    projectId: string,
    id: string,
    select: S,
  ): Promise<Prisma.DatasourceGetPayload<{ select: S }>> {
    const datasource = await this.prisma.datasource.findFirst({
      where: { id, projectId },
      select,
    });
    if (!datasource) throw new NotFoundException('Datasource not found');
    return datasource as Prisma.DatasourceGetPayload<{ select: S }>;
  }

  /** Full row of a connection of the project (404 otherwise). */
  private async findOwnedRow(projectId: string, id: string) {
    const datasource = await this.prisma.datasource.findFirst({
      where: { id, projectId },
    });
    if (!datasource) throw new NotFoundException('Datasource not found');
    return datasource;
  }

  private async assertProject(projectId: string): Promise<void> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true },
    });
    if (!project) throw new NotFoundException('Project not found');
  }

  private toResponse<T extends { config: Prisma.JsonValue; type?: string }>(
    datasource: T,
  ) {
    return {
      ...datasource,
      config:
        datasource.type === 'HTTP_API'
          ? datasource.config
          : redactDatasourceConfig(datasource.config),
    };
  }

  /** Names and endpoints are unique within the project. */
  private async assertConnectionUnique(
    projectId: string,
    name: string,
    type: string,
    config: unknown,
    excludeId?: string,
  ): Promise<void> {
    const existingConnections = await this.prisma.datasource.findMany({
      where: { projectId, id: excludeId ? { not: excludeId } : undefined },
      select: { name: true, type: true, config: true },
    });

    assertHttpApiNameFree(existingConnections, type, name);
    const nameKey = connectionNameKey(name);
    if (
      existingConnections.some(
        (connection) => connectionNameKey(connection.name) === nameKey,
      )
    ) {
      throw new ConflictException({
        message: 'Connection name already exists',
        code: 'CONNECTION_NAME_TAKEN',
      });
    }

    const endpointKey = this.endpointKey(type, config);
    if (!endpointKey) return;

    const duplicateEndpoint = existingConnections.some(
      (connection) =>
        this.endpointKey(connection.type, connection.config) === endpointKey,
    );
    if (duplicateEndpoint) {
      throw new ConflictException({
        message: 'Connection endpoint already exists',
        code: 'CONNECTION_ENDPOINT_TAKEN',
      });
    }
  }

  /** Refuses a protocol this site switched off (ENABLED_DRIVERS). */
  private assertDriverEnabled(type: string): void {
    if (this.drivers.isDisabled(type))
      throw new BadRequestException({
        message: `The ${type} driver is switched off on this server (ENABLED_DRIVERS)`,
        code: 'DRIVER_DISABLED',
      });
  }

  /** Config to store for a protocol, validated and normalized by its driver. */
  private protocolConfig(
    type: string,
    config: Record<string, unknown>,
  ): Record<string, unknown> {
    return this.drivers.for(type)?.normalizeConfig(type, config) ?? config;
  }

  /** Identity of the device of a connection, for duplicate checks. */
  private endpointKey(type: string, config: unknown): string | null {
    const driver = this.drivers.for(type);
    return driver
      ? driver.endpointKey(this.normalizeType(type), config)
      : urlEndpointKey(config);
  }

  private endpointChanged(
    type: string,
    current: unknown,
    incoming: unknown,
  ): boolean {
    const next = this.endpointKey(type, incoming);
    return next !== null && next !== this.endpointKey(type, current);
  }

  /** Closes pooled connections of a connection's (previous) settings. */
  private async release(row: {
    type?: string;
    config: Prisma.JsonValue;
  }): Promise<void> {
    const drivers = row.type
      ? [this.drivers.for(row.type)]
      : this.drivers.all();
    for (const driver of drivers) await driver?.release(row.config);
  }

  private normalizeType(value: string) {
    return value.trim().toUpperCase();
  }

  private jsonObject(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  }
}
