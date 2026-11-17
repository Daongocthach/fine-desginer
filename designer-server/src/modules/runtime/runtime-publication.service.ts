import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  popupInstanceRows,
  actionTagReferences,
  type LegacyWidget,
  type LegacyAction,
} from '../../hmi-core';
import { withoutRuntimeAuth } from '../../hmi-core/runtime-retired';
import {
  DatabaseQueryService,
  type DatabaseQueryOutcome,
} from '../database-connections/query/database-query.service';
import { ReleasesService } from '../hmi/releases.service';
import { isRuntimeDbConnection } from './runtime-db.constants';
import { RuntimeDbQueryService } from './runtime-db-query.service';
import { TAG_LIST_ORDER, tagListWhere } from '../projects/tag-list-query';
import {
  dataTableScopes,
  tagListScopes,
  type DataTableScope,
  type TagListScope,
} from './published-widget-data';
import { collectWriteLimits, type WriteLimits } from './write-limits';

export const DATA_TABLE_CACHE_TTL_MS = 5000;
const DATA_TABLE_CACHE_LIMIT = 500;
export type RuntimeDataTableResult = Omit<
  DatabaseQueryOutcome,
  'detail' | 'invalidReason' | 'invalidToken'
> & { fetchedAt: string };
interface DataTableCacheEntry {
  expiresAt: number;
  promise: Promise<RuntimeDataTableResult>;
}
export interface TagListPageQuery {
  widgetId: string;
  offset: number;
  limit: number;
}
interface PublicationView {
  snapshot: Prisma.JsonValue;
  tagScopes: Map<string, TagListScope>;
  dataTables: Map<string, DataTableScope>;
  writeLimits: WriteLimits;
}

/** Published project data available to everyone. No identity, roles or visibility filtering. */
@Injectable()
export class RuntimePublicationService {
  private readonly cache = new Map<string, PublicationView>();
  private readonly dataTableCache = new Map<string, DataTableCacheEntry>();
  constructor(
    private readonly releases: ReleasesService,
    private readonly prisma: PrismaService,
    private readonly queries: DatabaseQueryService,
    private readonly runtimeDb: RuntimeDbQueryService,
  ) {}

  async publication(projectId: string, releaseId?: string) {
    const publication = await this.releases.active(projectId);
    if (releaseId && releaseId !== publication.id)
      throw releaseOutdated(publication.id);
    return {
      ...publication,
      snapshot: this.view(publication.id, publication.snapshot).snapshot,
    };
  }

  async assertPublished(projectId: string): Promise<void> {
    await this.releases.active(projectId);
  }

  async assertActiveRelease(
    projectId: string,
    releaseId?: string,
  ): Promise<void> {
    const active = await this.releases.active(projectId);
    if (releaseId && active.id !== releaseId) throw releaseOutdated(active.id);
  }

  async writeLimits(projectId: string): Promise<WriteLimits> {
    const publication = await this.releases.active(projectId);
    return this.view(publication.id, publication.snapshot).writeLimits;
  }

  async tagListPage(projectId: string, query: TagListPageQuery) {
    const publication = await this.releases.active(projectId);
    const scopes = this.view(publication.id, publication.snapshot).tagScopes;
    const scope = scopes.get(query.widgetId);
    if (!scope) throw new NotFoundException('Tag list table not found');
    const where = tagListWhere(projectId, scope.q, scope.datasourceId);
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
   * Rows of a DATA_TABLE widget of the active release. The widget must belong to the publication; its connection and query come from the
   * release, never from the client. Results are cached briefly per release
   * and widget, and concurrent requests share one query.
   */
  async dataTable(
    projectId: string,
    widgetId: string,
  ): Promise<RuntimeDataTableResult> {
    const publication = await this.releases.active(projectId);
    const scopes = this.view(publication.id, publication.snapshot).dataTables;
    const scope = scopes.get(widgetId);
    if (!scope) throw new NotFoundException('Data table not found');

    const key = `${publication.id}:${widgetId}`;
    const now = Date.now();
    const cached = this.dataTableCache.get(key);
    if (cached && cached.expiresAt > now) return cached.promise;

    const run = isRuntimeDbConnection(scope.connectionId)
      ? this.runtimeDb.query(projectId, scope.query, scope.maxRows)
      : this.queries.executeForRuntime({
          projectId: projectId,
          connectionId: scope.connectionId,
          sql: scope.query,
          maxRows: scope.maxRows,
        });
    const promise = run.then(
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

  private view(id: string, raw: Prisma.JsonValue): PublicationView {
    const cached = this.cache.get(id);
    if (cached) return cached;
    const snapshot = withoutRuntimeAuth(raw ?? {}) as unknown as {
      screens?: Array<{ id: string; type: string; config?: unknown }>;
      widgetsByScreen?: Record<string, LegacyWidget[]>;
      eventHandlers?: unknown[];
    };
    const rows = Object.values(snapshot.widgetsByScreen ?? {}).flat();
    const all = [
      ...rows,
      ...popupInstanceRows(
        rows,
        snapshot.widgetsByScreen ?? {},
        snapshot.screens ?? [],
        snapshot.eventHandlers as LegacyAction[] | undefined,
      ),
    ];
    const view = {
      snapshot: snapshot as unknown as Prisma.JsonValue,
      tagScopes: tagListScopes(rows),
      dataTables: dataTableScopes(rows),
      writeLimits: collectWriteLimits(
        all,
        actionTagReferences(snapshot.eventHandlers ?? []).writableTagIds,
      ),
    };
    if (this.cache.size >= 200) this.cache.clear();
    this.cache.set(id, view);
    return view;
  }
}

export function releaseOutdated(activeReleaseId: string | null) {
  return new ConflictException({
    message:
      'A different release of this project is active; reload the runtime',
    code: 'RELEASE_OUTDATED',
    activeReleaseId,
  });
}
