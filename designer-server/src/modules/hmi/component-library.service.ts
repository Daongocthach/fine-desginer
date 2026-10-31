import { migrateEquipmentDocument } from '../../hmi-core/retired-equipment';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Role } from '../../common/enums/role.enum';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import {
  BUILTIN_COMPONENTS,
  checkComponentRender,
  COMPONENT_KEY_RE,
  createResolver,
  isBuiltinId,
  isUuid,
  LEGACY_NATIVE_TYPES,
  validateComponentSource,
  type ComponentRef,
  type ComponentSource,
  type ComponentVersionRecord,
  type Issue,
  type RenderCheckState,
} from '../../hmi-core';
import { checksum, invalid } from './hmi-errors';

type Db = PrismaService | Prisma.TransactionClient;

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

export interface ValidationReport {
  valid: boolean;
  issues: Issue[];
  renderChecks: RenderCheckState[];
}

export interface CreateComponentInput {
  key: string;
  name: string;
  category?: string;
  description?: string;
  source: ComponentSource;
  origin?: 'USER' | 'AGENT';
}

export function hasPermission(user: AuthUser, code: string): boolean {
  return user.role === Role.ADMIN || (user.permissions ?? []).includes(code);
}

/**
 * Project component library: definitions with versions. PUBLISHED versions
 * are immutable (also enforced by a database trigger); edits go to the single
 * DRAFT version, which is created on demand with `latest + 1`.
 */
@Injectable()
export class ComponentLibraryService {
  constructor(private readonly prisma: PrismaService) {}

  /** Validates a source and runs render checks over sample and edge states. */
  validateSource(
    projectId: string,
    source: ComponentSource,
    resolverRecords: ComponentVersionRecord[] = [],
  ): ValidationReport {
    source = migrateEquipmentDocument(source);
    void projectId;
    const issues = validateComponentSource(source, {
      resolver: createResolver(resolverRecords),
    });
    const renderChecks = issues.some((issue) => issue.severity === 'error')
      ? []
      : checkComponentRender(source);
    for (const state of renderChecks) {
      if (!state.ok)
        issues.push({
          path: `render.${state.name}`,
          message: state.warnings.join('; ') || 'Render failed',
          severity: 'error',
        });
    }
    return {
      valid: !issues.some((issue) => issue.severity === 'error'),
      issues,
      renderChecks,
    };
  }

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

  /**
   * Resolves references for a project. Built-ins resolve for every project;
   * project definitions only when they belong to `projectId`. Nested
   * references of composite components are resolved too.
   */
  async resolve(
    projectId: string,
    refs: ComponentRef[],
    db: Db = this.prisma,
  ): Promise<{ records: ComponentVersionRecord[]; missing: ComponentRef[] }> {
    const records = new Map<string, ComponentVersionRecord>();
    const missing: ComponentRef[] = [];
    let pending = refs;
    for (let depth = 0; depth < 5 && pending.length; depth += 1) {
      const next: ComponentRef[] = [];
      const projectRefs: ComponentRef[] = [];
      for (const ref of pending) {
        const key = `${ref.id}@${ref.version}`;
        if (records.has(key)) continue;
        if (isBuiltinId(ref.id)) {
          const record = createResolver()(ref);
          if (record) records.set(key, record);
          else missing.push(ref);
        } else if (isUuid(ref.id) && Number.isInteger(ref.version))
          projectRefs.push(ref);
        else missing.push(ref);
      }
      if (projectRefs.length) {
        const rows = await db.componentVersion.findMany({
          where: {
            OR: projectRefs.map((ref) => ({
              definitionId: ref.id,
              version: ref.version,
            })),
            definition: { projectId },
          },
          include: { definition: true },
        });
        const found = new Set(
          rows.map((row) => `${row.definitionId}@${row.version}`),
        );
        for (const ref of projectRefs)
          if (!found.has(`${ref.id}@${ref.version}`)) missing.push(ref);
        for (const row of rows) {
          const record = this.toRecord(row);
          records.set(`${row.definitionId}@${row.version}`, record);
          if (record.source.kind === 'composite') {
            for (const node of Object.values(record.source.nodes))
              if (node.component) next.push(node.component);
          }
        }
      }
      for (const record of records.values()) {
        if (
          record.source.kind === 'composite' &&
          isBuiltinId(record.definitionId)
        ) {
          for (const node of Object.values(record.source.nodes))
            if (
              node.component &&
              !records.has(`${node.component.id}@${node.component.version}`)
            )
              next.push(node.component);
        }
      }
      pending = next;
    }
    return { records: [...records.values()], missing };
  }

  toRecord(row: {
    definitionId: string;
    version: number;
    status: string;
    source: Prisma.JsonValue;
    definition: {
      key: string;
      name: string;
      category: string;
      description: string | null;
    };
  }): ComponentVersionRecord {
    return {
      definitionId: row.definitionId,
      version: row.version,
      status: row.status === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT',
      key: row.definition.key,
      name: row.definition.name,
      category: row.definition.category,
      description: row.definition.description ?? undefined,
      source: migrateEquipmentDocument(
        row.source as unknown as ComponentSource,
      ),
    };
  }

  private async dependencies(
    projectId: string,
    source: ComponentSource,
    db: Db,
  ) {
    source = migrateEquipmentDocument(source);
    if (source.kind !== 'composite') return [];
    const refs = Object.values(source.nodes ?? {})
      .map((node) => node.component)
      .filter((ref): ref is ComponentRef => Boolean(ref));
    const { records, missing } = await this.resolve(projectId, refs, db);
    if (missing.length)
      throw invalid(
        'Composite references unknown components',
        missing.map((ref) => ({
          path: 'nodes',
          message: `${ref.id}@${ref.version} not found`,
          severity: 'error' as const,
        })),
      );
    return records;
  }

  async create(
    projectId: string,
    input: CreateComponentInput,
    user: AuthUser,
    db: Db = this.prisma,
  ) {
    input = { ...input, source: migrateEquipmentDocument(input.source) };
    if (!hasPermission(user, 'components.manage'))
      throw new ForbiddenException('Missing permission components.manage');
    if (!COMPONENT_KEY_RE.test(input.key))
      throw new BadRequestException(
        'key must be lower-case letters, digits and dashes (e.g. "cooling-fan")',
      );
    if (input.source?.kind !== 'template' && input.source?.kind !== 'composite')
      throw new BadRequestException(
        'Only template and composite components can be created',
      );
    const report = this.validateSource(
      projectId,
      input.source,
      await this.dependencies(projectId, input.source, db),
    );
    if (!report.valid) throw invalid('Component is invalid', report.issues);
    try {
      const definition = await db.componentDefinition.create({
        data: {
          projectId,
          key: input.key,
          kind: input.source.kind,
          name: input.name.trim(),
          category: input.category?.trim() || 'custom',
          description: input.description?.trim() || null,
          origin: input.origin ?? 'USER',
          createdById: user.id,
          versions: {
            create: {
              version: 1,
              status: 'DRAFT',
              source: input.source as unknown as Prisma.InputJsonValue,
              checksum: checksum(input.source),
              createdById: user.id,
            },
          },
        },
      });
      return { id: definition.id, version: 1, report };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new ConflictException(
          `A component with key "${input.key}" already exists in this project`,
        );
      throw error;
    }
  }

  /** Saves the draft source. Creates draft `latest + 1` when only published versions exist. */
  async saveDraft(
    projectId: string,
    id: string,
    input: {
      source: ComponentSource;
      name?: string;
      description?: string;
      category?: string;
      baseVersion?: number;
    },
    user: AuthUser,
  ) {
    input = { ...input, source: migrateEquipmentDocument(input.source) };
    if (!hasPermission(user, 'components.manage'))
      throw new ForbiddenException('Missing permission components.manage');
    if (!isUuid(id))
      throw new BadRequestException(
        'Built-in components cannot be edited; duplicate them into the project',
      );
    return this.prisma.$transaction(async (tx) => {
      const definition = await tx.componentDefinition.findFirst({
        where: { id, projectId },
        include: { versions: { orderBy: { version: 'desc' } } },
      });
      if (!definition) throw new NotFoundException('Component not found');
      if (input.source?.kind !== definition.kind)
        throw new BadRequestException('Component kind cannot change');
      const report = this.validateSource(
        projectId,
        input.source,
        await this.dependencies(projectId, input.source, tx),
      );
      if (!report.valid) throw invalid('Component is invalid', report.issues);
      const draft = definition.versions.find(
        (version) => version.status === 'DRAFT',
      );
      const latest = definition.versions[0]?.version ?? 0;
      if (
        input.baseVersion !== undefined &&
        draft &&
        draft.version !== input.baseVersion
      )
        throw new ConflictException(
          'The draft changed meanwhile; reload the component',
        );
      let version: number;
      if (draft) {
        const updated = await tx.componentVersion.updateMany({
          where: { id: draft.id, status: 'DRAFT', checksum: draft.checksum },
          data: {
            source: input.source as unknown as Prisma.InputJsonValue,
            checksum: checksum(input.source),
          },
        });
        if (updated.count !== 1)
          throw new ConflictException(
            'The draft changed meanwhile; reload the component',
          );
        version = draft.version;
      } else {
        version = latest + 1;
        await tx.componentVersion.create({
          data: {
            definitionId: id,
            version,
            status: 'DRAFT',
            source: input.source as unknown as Prisma.InputJsonValue,
            checksum: checksum(input.source),
            createdById: user.id,
          },
        });
      }
      await tx.componentDefinition.update({
        where: { id },
        data: {
          ...(input.name ? { name: input.name.trim() } : {}),
          ...(input.description !== undefined
            ? { description: input.description.trim() || null }
            : {}),
          ...(input.category ? { category: input.category.trim() } : {}),
        },
      });
      return { id, version, report };
    });
  }

  async publish(
    projectId: string,
    id: string,
    version: number,
    user: AuthUser,
    db?: Prisma.TransactionClient,
  ) {
    if (!hasPermission(user, 'components.publish'))
      throw new ForbiddenException('Missing permission components.publish');
    const run = async (tx: Prisma.TransactionClient) => {
      const row = await tx.componentVersion.findFirst({
        where: { definitionId: id, version, definition: { projectId } },
        include: { definition: true },
      });
      if (!row) throw new NotFoundException('Component version not found');
      if (row.status === 'PUBLISHED')
        return { id, version, status: 'PUBLISHED' as const };
      const source = migrateEquipmentDocument(
        row.source as unknown as ComponentSource,
      );
      const report = this.validateSource(
        projectId,
        source,
        await this.dependencies(projectId, source, tx),
      );
      if (!report.valid) throw invalid('Component is invalid', report.issues);
      if (source.kind === 'composite') {
        const { records } = await this.resolve(
          projectId,
          Object.values(source.nodes)
            .map((node) => node.component)
            .filter((ref): ref is ComponentRef => Boolean(ref)),
          tx,
        );
        const drafts = records.filter((record) => record.status === 'DRAFT');
        if (drafts.length)
          throw new BadRequestException(
            `Publish the components it uses first: ${drafts.map((record) => record.name).join(', ')}`,
          );
      }
      await tx.componentVersion.update({
        where: { id: row.id },
        data: {
          status: 'PUBLISHED',
          publishedAt: new Date(),
          publishedById: user.id,
        },
      });
      return { id, version, status: 'PUBLISHED' as const };
    };
    return db ? run(db) : this.prisma.$transaction(run);
  }

  async setArchived(
    projectId: string,
    id: string,
    archived: boolean,
    user: AuthUser,
  ) {
    if (!hasPermission(user, 'components.manage'))
      throw new ForbiddenException('Missing permission components.manage');
    const result = await this.prisma.componentDefinition.updateMany({
      where: { id, projectId },
      data: { archived },
    });
    if (result.count !== 1) throw new NotFoundException('Component not found');
    return { id, archived };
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

  nativeTypes(): readonly string[] {
    return LEGACY_NATIVE_TYPES;
  }
}
