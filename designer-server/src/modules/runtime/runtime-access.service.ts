import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  actionTagReferences,
  framePopupInstanceRows,
  popupInstanceRows,
  type LegacyWidget,
} from '../../hmi-core';
import {
  DatabaseQueryService,
  type DatabaseQueryOutcome,
} from '../database-connections/query/database-query.service';
import { ReleasesService } from '../hmi/releases.service';
import { TAG_LIST_ORDER, tagListWhere } from '../projects/tag-list-query';
import type { RuntimeViewer } from './runtime-viewer.interface';
import {
  dataTableScopes,
  filterWidgetsForRole,
  tagListScopes,
  type DataTableScope,
  widgetTagReferences,
  type TagListScope,
} from './widget-access';
import { collectWriteLimits, type WriteLimits } from './write-limits';

interface SnapshotShape {
  screens?: Array<{
    id: string;
    width?: number;
    height?: number;
    config?: unknown;
  }>;
  widgetsByScreen?: Record<string, LegacyWidget[]>;
  translations?: Array<{ widgetId?: string }>;
  writableTagIds?: string[];
  eventHandlers?: unknown[];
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
  /** DATA_TABLE widgets the role sees, by widget id, with the query they run. */
  dataTables: Map<string, DataTableScope>;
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
 * A DATA_TABLE result is shared by every viewer of the release for this long,
 * so many open runtimes polling one table run one query on the database.
 */
export const DATA_TABLE_CACHE_TTL_MS = 5000;
const DATA_TABLE_CACHE_LIMIT = 500;

export type RuntimeDataTableResult = Omit<
  DatabaseQueryOutcome,
  'detail' | 'invalidReason' | 'invalidToken'
> & {
  fetchedAt: string;
};

interface DataTableCacheEntry {
  expiresAt: number;
  promise: Promise<RuntimeDataTableResult>;
}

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

  /** DATA_TABLE results by release and widget (shared by all viewers). */
  private readonly dataTableCache = new Map<string, DataTableCacheEntry>();

  constructor(
    private readonly releases: ReleasesService,
    private readonly prisma: PrismaService,
    private readonly queries: DatabaseQueryService,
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

  /**
   * Rows of a DATA_TABLE widget of the active release. The widget must be
   * visible to the viewer's role; its connection and query come from the
   * release, never from the client. Results are cached briefly per release
   * and widget, and concurrent requests share one query.
   */
  async dataTable(
    viewer: RuntimeViewer,
    widgetId: string,
  ): Promise<RuntimeDataTableResult> {
    const publication = await this.releases.active(viewer.projectId);
    const scopes = viewer.unrestricted
      ? dataTableScopes(allWidgets(publication.snapshot))
      : this.view(publication.id, publication.snapshot, viewer.roleId)
          .dataTables;
    const scope = scopes.get(widgetId);
    if (!scope) throw new NotFoundException('Data table not found');

    const key = `${publication.id}:${widgetId}`;
    const now = Date.now();
    const cached = this.dataTableCache.get(key);
    if (cached && cached.expiresAt > now) return cached.promise;

    const promise = this.queries
      .executeForRuntime({
        projectId: viewer.projectId,
        connectionId: scope.connectionId,
        sql: scope.query,
        maxRows: scope.maxRows,
      })
      .then(
        ({
          detail: _detail,
          invalidReason: _reason,
          invalidToken: _token,
          ...outcome
        }) => ({
          ...outcome,
          fetchedAt: new Date().toISOString(),
        }),
      );
    if (this.dataTableCache.size >= DATA_TABLE_CACHE_LIMIT) {
      for (const [entryKey, entry] of this.dataTableCache)
        if (entry.expiresAt <= now) this.dataTableCache.delete(entryKey);
      if (this.dataTableCache.size >= DATA_TABLE_CACHE_LIMIT)
        this.dataTableCache.clear();
    }
    // While the query runs the entry never expires, so a slow connection is
    // not queried again; the TTL starts once the result is known.
    const entry: DataTableCacheEntry = {
      expiresAt: Number.POSITIVE_INFINITY,
      promise,
    };
    this.dataTableCache.set(key, entry);
    promise.then(
      () => {
        entry.expiresAt = Date.now() + DATA_TABLE_CACHE_TTL_MS;
      },
      // Unexpected errors (e.g. credentials unavailable) are not cached.
      () => {
        if (this.dataTableCache.get(key) === entry)
          this.dataTableCache.delete(key);
      },
    );
    return promise;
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
  const dataTables = new Map<string, DataTableScope>();
  const visibleWidgets: LegacyWidget[] = [];

  for (const [screenId, rows] of Object.entries(source.widgetsByScreen ?? {})) {
    const visible = filterWidgetsForRole(
      Array.isArray(rows) ? rows : [],
      roleId,
    );
    widgetsByScreen[screenId] = visible;
    visibleWidgets.push(...visible, ...popupInstanceRows(visible));
    visible.forEach((row) => visibleWidgetIds.add(row.id));
    for (const [id, scope] of tagListScopes(visible)) tagScopes.set(id, scope);
    for (const [id, scope] of dataTableScopes(visible))
      dataTables.set(id, scope);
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

  // Parameterized popups of a master screen opened from the screens it frames.
  for (const [screenId, rows] of Object.entries(
    framePopupInstanceRows(source.screens ?? [], widgetsByScreen),
  )) {
    const references = widgetTagReferences(
      screens.get(screenId) ?? { id: screenId },
      rows,
    );
    references.tagIds.forEach((id) => readable.add(id));
    for (const id of references.writableTagIds)
      if (!source.writableTagIds || releaseWritable.has(id)) writable.add(id);
    visibleWidgets.push(...rows);
  }

  // Screen and project event handlers run for every role: their tags are
  // readable, and writable when the release writes them.
  const handlers = actionTagReferences(source.eventHandlers ?? []);
  handlers.tagIds.forEach((id) => readable.add(id));
  for (const id of handlers.writableTagIds)
    if (!source.writableTagIds || releaseWritable.has(id)) writable.add(id);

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
    dataTables,
    writeLimits: collectWriteLimits(visibleWidgets),
  };
}

/** Widgets of every screen of a release (unrestricted viewers), with parameterized popup content. */
function allWidgets(snapshot: Prisma.JsonValue): LegacyWidget[] {
  const source = (snapshot ?? {}) as SnapshotShape;
  const widgetsByScreen = source.widgetsByScreen ?? {};
  return [
    ...Object.values(widgetsByScreen).flatMap((rows) =>
      Array.isArray(rows) ? [...rows, ...popupInstanceRows(rows)] : [],
    ),
    ...Object.values(
      framePopupInstanceRows(source.screens ?? [], widgetsByScreen),
    ).flat(),
  ];
}

/** Tag list tables of every screen of a release (unrestricted viewers). */
function allTagScopes(snapshot: Prisma.JsonValue): Map<string, TagListScope> {
  return tagListScopes(allWidgets(snapshot));
}
