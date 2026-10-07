import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import type { LegacyWidget } from '../../hmi-core';
import { ReleasesService } from '../hmi/releases.service';
import { TAG_LIST_ORDER, tagListWhere } from '../projects/tag-list-query';
import type { RuntimeViewer } from './runtime-viewer.interface';
import {
  filterWidgetsForRole,
  tagListScopes,
  widgetTagReferences,
  type TagListScope,
} from './widget-access';
import { collectWriteLimits, type WriteLimits } from './write-limits';

interface SnapshotShape {
  screens?: Array<{ id: string; width?: number; height?: number }>;
  widgetsByScreen?: Record<string, LegacyWidget[]>;
  translations?: Array<{ widgetId?: string }>;
  writableTagIds?: string[];
  [key: string]: unknown;
}

export interface RoleView {
  publicationId: string;
  snapshot: Prisma.JsonValue;
  /** Tags of the widgets the role sees. */
  readableTagIds: Set<string>;
  /** Tags the role's widgets write, limited to the release's writable tags. */
  writableTagIds: Set<string>;
  /**
   * Tag list tables the role sees, by widget id: their tags are readable too,
   * resolved against the database on demand (see `readableTagIds`).
   */
  tagScopes: Map<string, TagListScope>;
  /** Write limits of the tags the role's widgets write (see `write-limits.ts`). */
  writeLimits: WriteLimits;
}

export interface TagListPageQuery {
  widgetId: string;
  offset: number;
  limit: number;
}

const CACHE_LIMIT = 200;

/**
 * The active release as one runtime role sees it. Hidden widgets (and their
 * children, bindings, actions and translations) are removed on the server, so
 * they never reach the browser, and the tags a role may read or write follow
 * the widgets it sees.
 */
@Injectable()
export class RuntimeAccessService {
  /** Keyed by release id and role, so a new release or rollback is a new entry. */
  private readonly cache = new Map<string, RoleView>();
  /** Write limits of unrestricted viewers (every widget), keyed by release id. */
  private readonly unrestrictedLimits = new Map<string, WriteLimits>();

  constructor(
    private readonly releases: ReleasesService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Active release for the viewer. `releaseId` is the release a Runtime build
   * belongs to: when another release became active meanwhile, the client must
   * reload instead of silently receiving another design (409 RELEASE_OUTDATED).
   */
  async publication(viewer: RuntimeViewer, releaseId?: string) {
    const publication = await this.releases.active(viewer.projectId);
    if (releaseId && releaseId !== publication.id)
      throw releaseOutdated(publication.id);
    if (viewer.unrestricted) return publication;
    const view = this.view(publication.id, publication.snapshot, viewer.roleId);
    return { ...publication, snapshot: view.snapshot };
  }

  /**
   * Writes from a runtime built for `releaseId` are only accepted while that
   * release is active, so an old tab never writes with the rules of a newer
   * release (or of a rollback target).
   */
  async assertActiveRelease(projectId: string, releaseId: string | undefined) {
    if (!releaseId) return;
    const activeId = await this.releases.activeId(projectId);
    if (activeId !== releaseId) throw releaseOutdated(activeId);
  }

  /** Readable/writable tags of a restricted viewer; undefined for unrestricted viewers (no limit). */
  async tagAccess(
    viewer: RuntimeViewer,
  ): Promise<
    | Pick<RoleView, 'readableTagIds' | 'writableTagIds' | 'tagScopes'>
    | undefined
  > {
    if (viewer.unrestricted) return undefined;
    const publication = await this.releases
      .active(viewer.projectId)
      .catch(() => null);
    if (!publication)
      return {
        readableTagIds: new Set(),
        writableTagIds: new Set(),
        tagScopes: new Map(),
      };
    return this.view(publication.id, publication.snapshot, viewer.roleId);
  }

  /**
   * Write limits from the widgets of the active release the viewer sees
   * (every widget for unrestricted viewers). No active release: no limits.
   */
  async writeLimits(viewer: RuntimeViewer): Promise<WriteLimits> {
    const publication = await this.releases
      .active(viewer.projectId)
      .catch(() => null);
    if (!publication) return new Map();
    if (!viewer.unrestricted)
      return this.view(publication.id, publication.snapshot, viewer.roleId)
        .writeLimits;
    const cached = this.unrestrictedLimits.get(publication.id);
    if (cached) return cached;
    const limits = collectWriteLimits(allWidgets(publication.snapshot));
    if (this.unrestrictedLimits.size >= CACHE_LIMIT)
      this.unrestrictedLimits.clear();
    this.unrestrictedLimits.set(publication.id, limits);
    return limits;
  }

  /**
   * The requested tags the viewer may read: tags of the widgets its role sees,
   * plus tags listed by a tag list table it sees. Others are dropped.
   */
  async readableTagIds(
    viewer: RuntimeViewer,
    tagIds: readonly string[],
  ): Promise<string[]> {
    const allowed = await this.tagAccess(viewer);
    if (!allowed) return [...tagIds];
    const kept: string[] = [];
    const rest: string[] = [];
    for (const id of tagIds)
      (allowed.readableTagIds.has(id) ? kept : rest).push(id);
    if (!rest.length || !allowed.tagScopes.size) return kept;
    // Deduplicated: several tables with the same filter are one condition.
    const scopes = new Map<string, Prisma.TagWhereInput>();
    for (const scope of allowed.tagScopes.values()) {
      const key = `${scope.datasourceId ?? ''}\n${scope.q ?? ''}`;
      if (!scopes.has(key))
        scopes.set(
          key,
          tagListWhere(viewer.projectId, scope.q, scope.datasourceId),
        );
    }
    const listed = await this.prisma.tag.findMany({
      where: { id: { in: rest }, OR: [...scopes.values()] },
      select: { id: true },
    });
    return [...kept, ...listed.map((tag) => tag.id)];
  }

  /**
   * One page of the tags a tag list table of the active release shows. The
   * table must be visible to the viewer's role; its filter comes from the
   * release, never from the client.
   */
  async tagListPage(viewer: RuntimeViewer, query: TagListPageQuery) {
    const publication = await this.releases.active(viewer.projectId);
    const scopes = viewer.unrestricted
      ? allTagScopes(publication.snapshot)
      : this.view(publication.id, publication.snapshot, viewer.roleId)
          .tagScopes;
    const scope = scopes.get(query.widgetId);
    if (!scope) throw new NotFoundException('Tag list table not found');
    const where = tagListWhere(viewer.projectId, scope.q, scope.datasourceId);
    const [items, total] = await this.prisma.$transaction([
      this.prisma.tag.findMany({
        where,
        select: {
          id: true,
          name: true,
          dataType: true,
          unit: true,
          access: true,
          address: scope.columns.includes('address'),
        },
        orderBy: TAG_LIST_ORDER,
        skip: query.offset,
        take: query.limit,
      }),
      this.prisma.tag.count({ where }),
    ]);
    return { items, total, offset: query.offset, limit: query.limit };
  }

  private view(
    publicationId: string,
    snapshot: Prisma.JsonValue,
    roleId: string | null,
  ): RoleView {
    const key = `${publicationId}:${roleId ?? 'anonymous'}`;
    const cached = this.cache.get(key);
    if (cached) return cached;
    const view = buildRoleView(publicationId, snapshot, roleId);
    if (this.cache.size >= CACHE_LIMIT) this.cache.clear();
    this.cache.set(key, view);
    return view;
  }
}

/** The client runs a release that is no longer active (publish or rollback happened). */
export function releaseOutdated(activeReleaseId: string | null) {
  return new ConflictException({
    message:
      'A different release of this project is active; reload the runtime',
    code: 'RELEASE_OUTDATED',
    activeReleaseId,
  });
}

export function buildRoleView(
  publicationId: string,
  snapshot: Prisma.JsonValue,
  roleId: string | null,
): RoleView {
  const source = (snapshot ?? {}) as SnapshotShape;
  const screens = new Map(
    (source.screens ?? []).map((screen) => [screen.id, screen]),
  );
  const releaseWritable = new Set(source.writableTagIds ?? []);
  const readable = new Set<string>();
  const writable = new Set<string>();
  const visibleWidgetIds = new Set<string>();
  const widgetsByScreen: Record<string, LegacyWidget[]> = {};
  const tagScopes = new Map<string, TagListScope>();
  const visibleWidgets: LegacyWidget[] = [];

  for (const [screenId, rows] of Object.entries(source.widgetsByScreen ?? {})) {
    const visible = filterWidgetsForRole(
      Array.isArray(rows) ? rows : [],
      roleId,
    );
    widgetsByScreen[screenId] = visible;
    visibleWidgets.push(...visible);
    visible.forEach((row) => visibleWidgetIds.add(row.id));
    for (const [id, scope] of tagListScopes(visible)) tagScopes.set(id, scope);
    const references = widgetTagReferences(
      screens.get(screenId) ?? { id: screenId },
      visible,
    );
    references.tagIds.forEach((id) => readable.add(id));
    for (const id of references.writableTagIds) {
      // Format 1 releases have no list; TagWriteService still checks the release.
      if (!source.writableTagIds || releaseWritable.has(id)) writable.add(id);
    }
  }

  const filtered: SnapshotShape = {
    ...source,
    widgetsByScreen,
    translations: (source.translations ?? []).filter(
      (item) => !item.widgetId || visibleWidgetIds.has(item.widgetId),
    ),
    writableTagIds: [...writable].sort(),
    // The document form of the release is not used by the runtime page and
    // would expose hidden nodes; restricted viewers do not receive it.
    documents: {},
    components: {},
  };
  return {
    publicationId,
    snapshot: filtered as unknown as Prisma.JsonValue,
    readableTagIds: readable,
    writableTagIds: writable,
    tagScopes,
    writeLimits: collectWriteLimits(visibleWidgets),
  };
}

/** Widgets of every screen of a release (unrestricted viewers). */
function allWidgets(snapshot: Prisma.JsonValue): LegacyWidget[] {
  const source = (snapshot ?? {}) as SnapshotShape;
  return Object.values(source.widgetsByScreen ?? {}).flatMap((rows) =>
    Array.isArray(rows) ? rows : [],
  );
}

/** Tag list tables of every screen of a release (unrestricted viewers). */
function allTagScopes(snapshot: Prisma.JsonValue): Map<string, TagListScope> {
  return tagListScopes(allWidgets(snapshot));
}
