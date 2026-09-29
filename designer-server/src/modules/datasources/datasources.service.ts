import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  mergeDatasourceConfig,
  redactDatasourceConfig,
} from '../../common/security/datasource-config';
import { PrismaService } from '../../database/prisma.service';
import { RedisService } from '../../database/redis.service';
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
    @Optional() private readonly redis?: RedisService,
  ) {}
  /** Every global connection, with how many tags and projects use it. */
  async findAll() {
    const datasources = await this.prisma.datasource.findMany({
      include: { _count: { select: { tags: true } } },
      orderBy: { name: 'asc' },
    });
    const projectCounts = await this.projectCounts(
      datasources.map(({ id }) => id),
    );
    return datasources.map((datasource) => ({
      ...this.toResponse(datasource),
      projectCount: projectCounts.get(datasource.id) ?? 0,
    }));
  }
  async create(dto: CreateDatasourceDto) {
    const name = dto.name.trim();
    const type = this.normalizeType(dto.type);
    const config = dto.config ?? {};
    await this.assertConnectionUnique(name, config);

    const created = await this.prisma.datasource.create({
      data: {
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
    });

    const name = dto.name?.trim() ?? current.name;
    const type = dto.type ? this.normalizeType(dto.type) : current.type;
    // Stored secrets are only kept while the endpoint stays the same, so a
    // changed endpoint can never receive credentials it was not given.
    const config = dto.config
      ? this.endpointChanged(current.config, dto.config)
        ? dto.config
        : mergeDatasourceConfig(current.config, dto.config)
      : current.config;
    await this.assertConnectionUnique(name, config, id);

    const updated = await this.prisma.datasource.update({
      where: { id },
      data: {
        name: dto.name === undefined ? undefined : name,
        externalId: dto.externalId?.trim(),
        type: dto.type === undefined ? undefined : type,
        config:
          dto.config === undefined
            ? undefined
            : (config as Prisma.InputJsonValue),
      },
    });
    if (dto.config !== undefined)
      await this.opcUaClient.release(current.config);
    this.invalidateSnapshot(id);
    return this.toResponse(updated);
  }

  /**
   * Deletes the connection for every project. The database cascades the
   * delete to all tags created from it and to the widget bindings on them.
   */
  async remove(id: string) {
    const deleted = await this.prisma.datasource.delete({ where: { id } });
    await this.opcUaClient.release(deleted.config);
    this.invalidateSnapshot(id);
    return this.toResponse(deleted);
  }

  /** What a delete would remove, grouped by project. */
  async usage(id: string) {
    const datasource = await this.prisma.datasource.findUnique({
      where: { id },
      select: { id: true, name: true },
    });
    if (!datasource) throw new NotFoundException('Datasource not found');

    const tags = await this.prisma.tag.findMany({
      where: { datasourceId: id },
      select: {
        projectId: true,
        project: { select: { name: true } },
        _count: { select: { bindings: true } },
      },
    });
    const projects = new Map<
      string,
      { id: string; name: string; tagCount: number; bindingCount: number }
    >();
    for (const tag of tags) {
      const entry = projects.get(tag.projectId) ?? {
        id: tag.projectId,
        name: tag.project.name,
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

  private async projectCounts(ids: string[]) {
    if (!ids.length) return new Map<string, number>();
    const rows = await this.prisma.tag.groupBy({
      by: ['datasourceId', 'projectId'],
      where: { datasourceId: { in: ids } },
    });
    const counts = new Map<string, number>();
    for (const row of rows)
      counts.set(row.datasourceId, (counts.get(row.datasourceId) ?? 0) + 1);
    return counts;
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

  /** Values of one project's tags on a shared connection. */
  async snapshot(id: string, projectId: string, consumer = 'designer') {
    if (consumer !== 'designer' && consumer !== 'runtime') {
      throw new BadRequestException('consumer must be designer or runtime');
    }
    const cacheKey = `${consumer}:${id}:${projectId}`;
    const cached = this.snapshotCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const pending = this.snapshotRequests.get(cacheKey);
    if (pending) return pending;

    const request = this.loadSharedSnapshot(id, projectId, consumer);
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

  /**
   * Redis is a second cache level shared by every API instance, so one
   * OPC UA read serves all clients polling the same project/datasource.
   * Errors (e.g. project not running) are never cached.
   */
  private async loadSharedSnapshot(
    id: string,
    projectId: string,
    consumer: string,
  ): ReturnType<DatasourcesService['loadSnapshot']> {
    const redisKey = this.snapshotRedisKey(id, projectId, consumer);
    const shared =
      await this.redis?.getJson<
        Awaited<ReturnType<DatasourcesService['loadSnapshot']>>
      >(redisKey);
    if (shared) return shared;

    const value = await this.loadSnapshot(id, projectId, consumer);
    await this.redis?.setJson(redisKey, value, this.snapshotTtlMs);
    return value;
  }

  private snapshotRedisKey(id: string, projectId: string, consumer: string) {
    return `snapshot:${id}:${projectId}:${consumer}`;
  }

  private async loadSnapshot(id: string, projectId: string, consumer: string) {
    const [datasource, project] = await Promise.all([
      this.prisma.datasource.findUnique({
        where: { id },
        include: {
          tags: { where: { projectId }, orderBy: { name: 'asc' } },
        },
      }),
      this.prisma.project.findUnique({
        where: { id: projectId },
        select: { status: true },
      }),
    ]);
    if (!datasource) throw new NotFoundException('Datasource not found');
    if (!project) throw new NotFoundException('Project not found');

    const timestamp = new Date().toISOString();
    const type = this.normalizeType(datasource.type);
    if (type === 'OPC_UA') {
      const projectStatus = project.status;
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
        projectId,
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
        projectId,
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
      projectId,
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
    for (const store of [this.snapshotCache, this.snapshotRequests]) {
      for (const key of store.keys()) {
        if (key.split(':')[1] === id) store.delete(key);
      }
    }
    // Fire-and-forget: RedisService logs and swallows its own failures.
    void this.redis?.deleteByPattern(`snapshot:${id}:*`);
  }

  async browse(id: string, parentNodeId?: string, recursive = false) {
    const datasource = await this.prisma.datasource.findUnique({
      where: { id },
      select: {
        id: true,
        type: true,
        config: true,
      },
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

  /** Connections are global, so names and endpoints are unique system-wide. */
  private async assertConnectionUnique(
    name: string,
    config: unknown,
    excludeId?: string,
  ): Promise<void> {
    const existingConnections = await this.prisma.datasource.findMany({
      where: { id: excludeId ? { not: excludeId } : undefined },
      select: { name: true, type: true, config: true },
    });

    const nameKey = this.normalizeConnectionName(name);
    if (
      existingConnections.some(
        (connection) =>
          this.normalizeConnectionName(connection.name) === nameKey,
      )
    ) {
      throw new ConflictException('Connection name already exists');
    }

    const endpointKey = this.normalizeConnectionEndpoint(config);
    if (!endpointKey) return;

    const duplicateEndpoint = existingConnections.some(
      (connection) =>
        this.normalizeConnectionEndpoint(connection.config) === endpointKey,
    );
    if (duplicateEndpoint) {
      throw new ConflictException('Connection endpoint already exists');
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

  private endpointChanged(current: unknown, incoming: unknown): boolean {
    const next = this.normalizeConnectionEndpoint(incoming);
    return next !== null && next !== this.normalizeConnectionEndpoint(current);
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
