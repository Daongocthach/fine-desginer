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
              gateway: { project: { members: { some: { userId: user.id } } } },
            },
    });
    return datasources.map((datasource) => this.toResponse(datasource));
  }
  async create(dto: CreateDatasourceDto) {
    await this.validateGateway(dto.projectId, dto.gatewayId);
    const name = dto.name.trim();
    const type = this.normalizeType(dto.type);
    const config = dto.config ?? {};
    await this.assertConnectionUnique(dto.projectId, name, type, config);

    const { projectId: _, ...data } = dto;
    const created = await this.prisma.datasource.create({
      data: {
        ...data,
        name,
        externalId: dto.externalId.trim(),
        type,
        config: config as Prisma.InputJsonValue,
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
      type,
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
    return this.toResponse(updated);
  }
  async remove(id: string) {
    const deleted = await this.prisma.datasource.delete({ where: { id } });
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

  async snapshot(id: string) {
    const datasource = await this.prisma.datasource.findUnique({
      where: { id },
      include: {
        gateway: { select: { projectId: true } },
        tags: { orderBy: { name: 'asc' } },
      },
    });
    if (!datasource) throw new NotFoundException('Datasource not found');

    const timestamp = new Date().toISOString();
    const type = this.normalizeType(datasource.type);
    if (type === 'OPC_UA') {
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

  async browse(id: string, parentNodeId?: string, recursive = false) {
    const datasource = await this.prisma.datasource.findUnique({
      where: { id },
      select: { id: true, type: true, config: true },
    });
    if (!datasource) throw new NotFoundException('Datasource not found');
    if (this.normalizeType(datasource.type) !== 'OPC_UA') {
      throw new BadRequestException(
        'Node browsing is available only for OPC_UA datasources',
      );
    }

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
    type: string,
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

    if (this.normalizeType(type) !== 'OPC_UA') return;
    const endpointKey = this.normalizeOpcUaEndpoint(config);
    if (!endpointKey) return;

    const duplicateEndpoint = existingConnections.some(
      (connection) =>
        this.normalizeType(connection.type) === 'OPC_UA' &&
        this.normalizeOpcUaEndpoint(connection.config) === endpointKey,
    );
    if (duplicateEndpoint) {
      throw new ConflictException(
        'OPC UA endpoint already exists in this project',
      );
    }
  }

  private normalizeConnectionName(value: string): string {
    return value.normalize('NFKC').trim().toLowerCase();
  }

  private normalizeOpcUaEndpoint(configValue: unknown): string | null {
    const config = this.jsonObject(configValue);
    const endpointValue = config.endpoint ?? config.endpointUrl;
    if (typeof endpointValue !== 'string' || !endpointValue.trim()) return null;

    const endpoint = endpointValue.trim();
    try {
      const parsed = new URL(endpoint);
      if (parsed.protocol.toLowerCase() !== 'opc.tcp:') return endpoint;
      const pathname =
        parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
      return `opc.tcp://${parsed.host.toLowerCase()}${pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return endpoint.replace(/\/+$/, '');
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
