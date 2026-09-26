import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import {
  mergeDatasourceConfig,
  redactDatasourceConfig,
} from '../../common/security/datasource-config';
import { PrismaService } from '../../database/prisma.service';
import { CreateDatasourceDto } from './dto/create-datasource.dto';
import { UpdateDatasourceDto } from './dto/update-datasource.dto';
import { OpcUaClientService } from './opc-ua-client.service';
@Injectable()
export class DatasourcesService {
  private readonly snapshotTtlMs = 900;
  private readonly snapshotCache = new Map<
    string,
    {
      expiresAt: number;
      value: Awaited<ReturnType<DatasourcesService['loadSnapshot']>>;
    }
  >();
  private readonly snapshotRequests = new Map<
    string,
    ReturnType<DatasourcesService['loadSnapshot']>
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly opcUaClient: OpcUaClientService,
  ) {}
  async findAll(user: AuthUser) {
    const datasources = await this.prisma.datasource.findMany({
      where:
        user.role === Role.ADMIN
          ? {}
          : {
              projectLinks: {
                some: { project: { members: { some: { userId: user.id } } } },
              },
            },
    });
    return datasources.map((datasource) => this.toResponse(datasource));
  }
  async library() {
    const datasources = await this.prisma.datasource.findMany({
      include: {
        gateway: { select: { id: true, name: true, projectId: true } },
        _count: { select: { tags: true, projectLinks: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    return datasources.map((datasource) => this.toResponse(datasource));
  }
  async create(dto: CreateDatasourceDto) {
    await this.validateGateway(dto.projectId, dto.gatewayId);
    const name = dto.name.trim();
    const type = this.normalizeType(dto.type);
    const config = dto.config ?? {};
    await this.assertConnectionUnique(dto.projectId, name, config);

    const { projectId: _, ...data } = dto;
    const created = await this.prisma.datasource.create({
      data: {
        ...data,
        name,
        externalId: dto.externalId.trim(),
        type,
        config: config as Prisma.InputJsonValue,
        projectLinks: { create: { projectId: dto.projectId } },
      },
    });
    return this.toResponse(created);
  }
  async findOne(id: string) {
    const datasource = await this.prisma.datasource.findUniqueOrThrow({
      where: { id },
    });
    return this.toResponse(datasource);
  }
  async update(id: string, dto: UpdateDatasourceDto) {
    const current = await this.prisma.datasource.findUniqueOrThrow({
      where: { id },
      include: { gateway: true },
    });
    if (dto.gatewayId)
      await this.validateGateway(current.gateway.projectId, dto.gatewayId);

    const name = dto.name?.trim() ?? current.name;
    const type = dto.type ? this.normalizeType(dto.type) : current.type;
    const config = dto.config
      ? mergeDatasourceConfig(current.config, dto.config)
      : current.config;
    await this.assertConnectionUnique(
      current.gateway.projectId,
      name,
      config,
      id,
    );

    const updated = await this.prisma.datasource.update({
      where: { id },
      data: {
        ...dto,
        name: dto.name === undefined ? undefined : name,
        externalId: dto.externalId?.trim(),
        type: dto.type === undefined ? undefined : type,
        config:
          dto.config === undefined
            ? undefined
            : (config as Prisma.InputJsonValue),
      },
    });
    this.invalidateSnapshot(id);
    return this.toResponse(updated);
  }
  async remove(id: string) {
    const linkCount = await this.prisma.projectDatasource.count({
      where: { datasourceId: id },
    });
    if (linkCount > 1) {
      throw new ConflictException(
        'Shared connection is used by multiple projects; detach it instead',
      );
    }
    const deleted = await this.prisma.datasource.delete({ where: { id } });
    this.invalidateSnapshot(id);
    return this.toResponse(deleted);
  }

  async testConnection(id: string) {
    const datasource = await this.prisma.datasource.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        type: true,
        status: true,
        config: true,
        gateway: { select: { project: { select: { status: true } } } },
        _count: { select: { tags: true } },
      },
    });
    if (!datasource) throw new NotFoundException('Datasource not found');

    const checkedAt = new Date().toISOString();
    if (this.normalizeType(datasource.type) === 'SIMULATOR') {
      return {
        datasourceId: datasource.id,
        name: datasource.name,
        type: 'SIMULATOR',
        connected: true,
        supported: true,
        status: 'SIMULATED',
        tagCount: datasource._count.tags,
        checkedAt,
        message: 'Simulator is ready; no network connection was attempted.',
      };
    }

    if (this.normalizeType(datasource.type) === 'OPC_UA') {
      this.assertDesignerConnectionAllowed(datasource.gateway?.project?.status);
      try {
        const config = this.opcUaClient.parseConfig(datasource.config);
        await this.opcUaClient.testConnection(config);
        return {
          datasourceId: datasource.id,
          name: datasource.name,
          type: 'OPC_UA',
          connected: true,
          supported: true,
          status: 'CONNECTED',
          tagCount: datasource._count.tags,
          checkedAt,
          message: `Connected to ${config.endpoint}`,
        };
      } catch {
        return {
          datasourceId: datasource.id,
          name: datasource.name,
          type: 'OPC_UA',
          connected: false,
          supported: true,
          status: 'ERROR',
          tagCount: datasource._count.tags,
          checkedAt,
          message: this.connectionError(),
        };
      }
    }

    return {
      datasourceId: datasource.id,
      name: datasource.name,
      type: this.normalizeType(datasource.type),
      connected: false,
      supported: false,
      status: 'UNSUPPORTED',
      tagCount: datasource._count.tags,
      checkedAt,
      message:
        'PLC connection testing is not available yet. Use datasource type SIMULATOR.',
    };
  }

  async snapshot(id: string, consumer = 'designer') {
    if (consumer !== 'designer' && consumer !== 'runtime') {
      throw new BadRequestException('consumer must be designer or runtime');
    }
    const cacheKey = `${consumer}:${id}`;
    const cached = this.snapshotCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const pending = this.snapshotRequests.get(cacheKey);
    if (pending) return pending;

    const request = this.loadSnapshot(id, consumer);
    this.snapshotRequests.set(cacheKey, request);
    try {
      const value = await request;
      this.snapshotCache.set(cacheKey, {
        expiresAt: Date.now() + this.snapshotTtlMs,
        value,
      });
      return value;
    } finally {
      this.snapshotRequests.delete(cacheKey);
    }
  }

  private async loadSnapshot(id: string, consumer: string) {
    const datasource = await this.prisma.datasource.findUnique({
      where: { id },
      include: {
        gateway: {
          select: {
            projectId: true,
            project: { select: { status: true } },
          },
        },
        tags: { orderBy: { name: 'asc' } },
      },
    });
    if (!datasource) throw new NotFoundException('Datasource not found');

    const timestamp = new Date().toISOString();
    const type = this.normalizeType(datasource.type);
    if (type === 'OPC_UA') {
      const projectStatus = datasource.gateway.project?.status;
      if (consumer === 'designer') {
        this.assertDesignerConnectionAllowed(projectStatus);
      } else if (projectStatus && projectStatus !== 'RUNNING') {
        throw new ConflictException(
          'Project must be running before the runtime can connect to OPC UA',
        );
      }
      const config = this.opcUaClient.parseConfig(datasource.config);
      const readings = await this.opcUaClient.read(
        config,
        datasource.tags.map((tag) => tag.address),
      );
      return {
        datasourceId: datasource.id,
        projectId: datasource.gateway.projectId,
        type,
        status: 'LIVE',
        supported: true,
        timestamp,
        values: datasource.tags.map((tag, index) => ({
          tagId: tag.id,
          externalId: tag.externalId,
          name: tag.name,
          address: tag.address,
          dataType: tag.dataType,
          unit: tag.unit,
          value: readings[index].value,
          quality: readings[index].quality,
          timestamp: readings[index].timestamp,
        })),
      };
    }
    if (type !== 'SIMULATOR') {
      return {
        datasourceId: datasource.id,
        projectId: datasource.gateway.projectId,
        type,
        status: 'UNSUPPORTED',
        supported: false,
        timestamp,
        values: [],
        message:
          'Simulated snapshots are available only for datasource type SIMULATOR.',
      };
    }
    return {
      datasourceId: datasource.id,
      projectId: datasource.gateway.projectId,
      type,
      status: 'SIMULATED',
      supported: true,
      timestamp,
      values: datasource.tags.map((tag) => ({
        tagId: tag.id,
        externalId: tag.externalId,
        name: tag.name,
        address: tag.address,
        dataType: tag.dataType,
        unit: tag.unit,
        value: this.simulateValue(tag.dataType, tag.config, Date.now()),
        quality: 'GOOD',
        timestamp,
      })),
    };
  }

  private invalidateSnapshot(id: string) {
    this.snapshotCache.delete(`designer:${id}`);
    this.snapshotCache.delete(`runtime:${id}`);
    this.snapshotRequests.delete(`designer:${id}`);
    this.snapshotRequests.delete(`runtime:${id}`);
  }

  async browse(id: string, parentNodeId?: string, recursive = false) {
    const datasource = await this.prisma.datasource.findUnique({
      where: { id },
      select: {
        id: true,
        type: true,
        config: true,
        gateway: { select: { project: { select: { status: true } } } },
      },
    });
    if (!datasource) throw new NotFoundException('Datasource not found');
    if (this.normalizeType(datasource.type) !== 'OPC_UA') {
      throw new BadRequestException(
        'Node browsing is available only for OPC_UA datasources',
      );
    }
    this.assertDesignerConnectionAllowed(datasource.gateway?.project?.status);

    const config = this.opcUaClient.parseConfig(datasource.config);
    const nodeId = parentNodeId ?? 'ns=0;i=85';
    const result = await this.opcUaClient.browse(config, nodeId, recursive);
    return {
      datasourceId: datasource.id,
      nodeId,
      parentNodeId: nodeId,
      recursive,
      truncated: result.truncated,
      nodes: result.nodes,
    };
  }

  private assertDesignerConnectionAllowed(projectStatus?: string) {
    if (projectStatus === 'RUNNING') {
      throw new ConflictException(
        'Stop the project before connecting to OPC UA from Designer',
      );
    }
  }

  private toResponse<T extends { config: Prisma.JsonValue }>(datasource: T) {
    return {
      ...datasource,
      config: redactDatasourceConfig(datasource.config),
    };
  }

  private async validateGateway(projectId: string, gatewayId?: string) {
    if (!gatewayId) return;
    const gateway = await this.prisma.gateway.findUnique({
      where: { id: gatewayId },
    });
    if (!gateway || gateway.projectId !== projectId)
      throw new BadRequestException('Gateway must belong to the same project');
  }

  private async assertConnectionUnique(
    projectId: string,
    name: string,
    config: unknown,
    excludeId?: string,
  ): Promise<void> {
    const existingConnections = await this.prisma.datasource.findMany({
      where: {
        gateway: { projectId },
        id: excludeId ? { not: excludeId } : undefined,
      },
      select: { name: true, type: true, config: true },
    });

    const nameKey = this.normalizeConnectionName(name);
    if (
      existingConnections.some(
        (connection) =>
          this.normalizeConnectionName(connection.name) === nameKey,
      )
    ) {
      throw new ConflictException(
        'Connection name already exists in this project',
      );
    }

    const endpointKey = this.normalizeConnectionEndpoint(config);
    if (!endpointKey) return;

    const duplicateEndpoint = existingConnections.some(
      (connection) =>
        this.normalizeConnectionEndpoint(connection.config) === endpointKey,
    );
    if (duplicateEndpoint) {
      throw new ConflictException(
        'Connection endpoint already exists in this project',
      );
    }
  }

  private normalizeConnectionName(value: string): string {
    return value.normalize('NFKC').trim().toLowerCase();
  }

  private normalizeConnectionEndpoint(configValue: unknown): string | null {
    const config = this.jsonObject(configValue);
    const endpointValue = config.endpoint ?? config.endpointUrl ?? config.url;
    if (typeof endpointValue !== 'string' || !endpointValue.trim()) return null;

    const endpoint = endpointValue.trim();
    try {
      const parsed = new URL(endpoint);
      const pathname =
        parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
      return `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}${pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return endpoint.replace(/\/+$/, '').toLowerCase();
    }
  }

  private normalizeType(value: string) {
    return value.trim().toUpperCase();
  }

  private connectionError(): string {
    return 'OPC UA connection failed';
  }

  private simulateValue(
    dataType: string,
    rawConfig: Prisma.JsonValue,
    nowMs: number,
  ): string | number | boolean | null {
    const config = this.jsonObject(rawConfig);
    const simulation = this.jsonObject(config.simulation);
    const mode = String(
      simulation.mode ?? config.simulationMode ?? 'constant',
    ).toLowerCase();
    const normalizedType = dataType.trim().toUpperCase();
    const min = this.numberValue(simulation.min ?? config.min);
    const max = this.numberValue(simulation.max ?? config.max);
    const configuredValue =
      simulation.value ??
      config.value ??
      simulation.initialValue ??
      config.initialValue ??
      config.defaultValue;
    const numericMin = min ?? 0;
    const numericMax = max ?? (normalizedType.includes('BOOL') ? 1 : 100);
    const periodMs = Math.max(
      100,
      this.numberValue(simulation.periodMs ?? config.periodMs) ?? 5000,
    );
    let value: unknown = configuredValue;

    if (mode === 'sine') {
      const phase = this.numberValue(simulation.phase) ?? 0;
      const ratio =
        (Math.sin((nowMs / periodMs) * Math.PI * 2 + phase) + 1) / 2;
      value = numericMin + ratio * (numericMax - numericMin);
    } else if (mode === 'sawtooth') {
      const ratio = (nowMs % periodMs) / periodMs;
      value = numericMin + ratio * (numericMax - numericMin);
    } else if (mode === 'toggle') {
      value = Math.floor(nowMs / periodMs) % 2 === 0;
    }

    if (value === undefined) {
      if (normalizedType.includes('BOOL')) value = false;
      else if (
        normalizedType.includes('INT') ||
        normalizedType.includes('FLOAT') ||
        normalizedType.includes('DOUBLE') ||
        normalizedType.includes('NUMBER') ||
        normalizedType.includes('REAL')
      ) {
        value = numericMin;
      } else if (
        normalizedType.includes('STRING') ||
        normalizedType.includes('TEXT')
      ) {
        value = '';
      } else {
        value = null;
      }
    }
    return this.coerceValue(value, normalizedType);
  }

  private coerceValue(value: unknown, dataType: string) {
    if (dataType.includes('BOOL')) {
      if (typeof value === 'string')
        return ['true', '1', 'on', 'yes'].includes(value.toLowerCase());
      return Boolean(value);
    }
    if (
      dataType.includes('INT') ||
      dataType.includes('FLOAT') ||
      dataType.includes('DOUBLE') ||
      dataType.includes('NUMBER') ||
      dataType.includes('REAL')
    ) {
      const numeric = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(numeric)) return 0;
      return dataType.includes('INT') ? Math.round(numeric) : numeric;
    }
    if (value === null || value === undefined) return null;
    if (dataType.includes('STRING') || dataType.includes('TEXT')) {
      return String(value);
    }
    return typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean'
      ? value
      : null;
  }

  private numberValue(value: unknown) {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '') {
      const numeric = Number(value);
      if (Number.isFinite(numeric)) return numeric;
    }
    return undefined;
  }

  private jsonObject(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  }
}
