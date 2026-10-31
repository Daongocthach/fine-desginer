/** Read queries of the component library (ComponentLibraryService): lists, one definition and its usage. */
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { migrateEquipmentDocument } from '../../hmi-core/retired-equipment';
import {
  BUILTIN_COMPONENTS,
  ComponentSource,
  isBuiltinId,
  isUuid,
  ComponentRef,
} from '../../hmi-core';

export interface ComponentSummary {
  id: string;
  key: string;
  name: string;
  kind: string;
  category: string;
  description: string | null;
  builtin: boolean;
  origin: string;
  archived: boolean;
  latestVersion: number;
  publishedVersion: number | null;
  draftVersion: number | null;
  keywords: string[];
  updatedAt: string | null;
}

export class ComponentLibraryQueries {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    projectId: string,
    query: {
      search?: string;
      category?: string;
      includeArchived?: boolean;
    } = {},
  ): Promise<ComponentSummary[]> {
    const search = query.search?.trim().toLowerCase();
    const builtins: ComponentSummary[] = BUILTIN_COMPONENTS.filter(
      (record) => record.category !== 'legacy',
    ).map((record) => ({
      id: record.definitionId,
      key: record.key,
      name: record.name,
      kind: record.source.kind,
      category: record.category,
      description: record.description ?? null,
      builtin: true,
      origin: 'BUILTIN',
      archived: false,
      latestVersion: record.version,
      publishedVersion: record.version,
      draftVersion: null,
      keywords: record.source.manifest.ai?.keywords ?? [],
      updatedAt: null,
    }));
    const definitions = await this.prisma.componentDefinition.findMany({
      where: {
        projectId,
        ...(query.includeArchived ? {} : { archived: false }),
      },
      include: {
        versions: {
          select: { version: true, status: true, source: true },
          orderBy: { version: 'desc' },
        },
      },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    const project: ComponentSummary[] = definitions.map((definition) => {
      const published = definition.versions.find(
        (version) => version.status === 'PUBLISHED',
      );
      const draft = definition.versions.find(
        (version) => version.status === 'DRAFT',
      );
      const latestSource = (definition.versions[0]?.source ??
        {}) as unknown as ComponentSource;
      return {
        id: definition.id,
        key: definition.key,
        name: definition.name,
        kind: definition.kind,
        category: definition.category,
        description: definition.description,
        builtin: false,
        origin: definition.origin,
        archived: definition.archived,
        latestVersion: definition.versions[0]?.version ?? 0,
        publishedVersion: published?.version ?? null,
        draftVersion: draft?.version ?? null,
        keywords: latestSource.manifest?.ai?.keywords ?? [],
        updatedAt: definition.updatedAt.toISOString(),
      };
    });
    return [...builtins, ...project].filter((item) => {
      if (query.category && item.category !== query.category) return false;
      if (!search) return true;
      return [
        item.name,
        item.key,
        item.description ?? '',
        item.category,
        ...item.keywords,
      ].some((text) => text.toLowerCase().includes(search));
    });
  }

  async get(projectId: string, id: string) {
    if (isBuiltinId(id)) {
      const versions = BUILTIN_COMPONENTS.filter(
        (record) => record.definitionId === id,
      );
      if (!versions.length) throw new NotFoundException('Component not found');
      const first = versions[0];
      return {
        id,
        key: first.key,
        name: first.name,
        kind: first.source.kind,
        category: first.category,
        description: first.description ?? null,
        builtin: true,
        archived: false,
        origin: 'BUILTIN',
        versions: versions.map((record) => ({
          version: record.version,
          status: record.status,
          source: record.source,
          publishedAt: null,
          createdAt: null,
        })),
      };
    }
    if (!isUuid(id)) throw new BadRequestException('Invalid component id');
    const definition = await this.prisma.componentDefinition.findFirst({
      where: { id, projectId },
      include: { versions: { orderBy: { version: 'desc' } } },
    });
    if (!definition) throw new NotFoundException('Component not found');
    return {
      id: definition.id,
      key: definition.key,
      name: definition.name,
      kind: definition.kind,
      category: definition.category,
      description: definition.description,
      builtin: false,
      archived: definition.archived,
      origin: definition.origin,
      versions: definition.versions.map((version) => ({
        version: version.version,
        status: version.status,
        source: migrateEquipmentDocument(version.source),
        publishedAt: version.publishedAt?.toISOString() ?? null,
        createdAt: version.createdAt.toISOString(),
      })),
    };
  }

  /** Number of instances per version across the project's draft documents. */
  async usage(projectId: string, id: string) {
    const documents = await this.prisma.screenDocumentRow.findMany({
      where: { screen: { projectId } },
      select: { screenId: true, document: true },
    });
    const byVersion: Record<number, number> = {};
    const screens = new Set<string>();
    for (const row of documents) {
      const nodes =
        (
          row.document as {
            nodes?: Record<string, { component?: ComponentRef }>;
          }
        ).nodes ?? {};
      for (const node of Object.values(nodes)) {
        if (node.component?.id !== id) continue;
        byVersion[node.component.version] =
          (byVersion[node.component.version] ?? 0) + 1;
        screens.add(row.screenId);
      }
    }
    return { byVersion, screens: [...screens] };
  }
}
