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
import { CreateDatasourceDto } from './dto/create-datasource.dto';
import { UpdateDatasourceDto } from './dto/update-datasource.dto';
import { OpcUaClientService } from './opc-ua-client.service';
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly opcUaClient: OpcUaClientService,
    @Optional() private readonly tagValues?: TagValueStore,
    @Optional() private readonly tagMetadata?: TagMetadataCache,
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
    // Stored values may come from the previous endpoint or type.
    await this.tagValues?.clear(id);
    this.tagMetadata?.invalidate();
    return this.toResponse(updated);
  }

  /**
   * Deletes the connection for every project. The database cascades the
   * delete to all tags created from it and to the widget bindings on them.
   *
   * Refused while a project using it is running, since its runtime would lose
   * its data mid-operation. Refused for published projects unless `force` is
   * set, because their published screens would lose their bindings.
   */
  async remove(id: string, force = false) {
    const { projects } = await this.usage(id);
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
    await this.opcUaClient.release(deleted.config);
    await this.tagValues?.clear(id);
    this.tagMetadata?.invalidate();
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

  async browse(
    id: string,
    parentNodeId?: string,
    recursive = false,
    page: { offset?: number; limit?: number; fresherThan?: number } = {},
  ) {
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
  async readNodes(id: string, nodeIds: string[]) {
    const config = await this.opcUaConfig(id);
    const values = await this.opcUaClient.read(config, [...new Set(nodeIds)]);
    return {
      datasourceId: id,
      readAt: new Date().toISOString(),
      values,
    };
  }

  /** Connection settings of an OPC UA datasource (404 when missing, 400 for other protocols). */
  async opcUaConfig(id: string) {
    const datasource = await this.prisma.datasource.findUnique({
      where: { id },
      select: { id: true, type: true, config: true },
    });
    if (!datasource) throw new NotFoundException('Datasource not found');
    if (this.normalizeType(datasource.type) !== 'OPC_UA') {
      throw new BadRequestException(
        'Node reading is available only for OPC_UA datasources',
      );
    }
    return this.opcUaClient.parseConfig(datasource.config);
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

  private jsonObject(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  }
}
