import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { LegacyWidget } from '../../hmi-core';
import { ReleasesService } from '../hmi/releases.service';
import type { RuntimeViewer } from './runtime-viewer.interface';
import { filterWidgetsForRole, widgetTagReferences } from './widget-access';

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

  constructor(private readonly releases: ReleasesService) {}

  /**
   * Active release for the viewer. `releaseId` is the release a Runtime build
   * belongs to: when another release became active meanwhile, the client must
   * reload instead of silently receiving another design (409 RELEASE_OUTDATED).
   */
  async publication(viewer: RuntimeViewer, releaseId?: string) {
    const publication = await this.releases.active(viewer.projectId);
    if (releaseId && releaseId !== publication.id) throw releaseOutdated(publication.id);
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
  ): Promise<Pick<RoleView, 'readableTagIds' | 'writableTagIds'> | undefined> {
    if (viewer.unrestricted) return undefined;
    const publication = await this.releases
      .active(viewer.projectId)
      .catch(() => null);
    if (!publication)
      return { readableTagIds: new Set(), writableTagIds: new Set() };
    return this.view(publication.id, publication.snapshot, viewer.roleId);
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
    message: 'A different release of this project is active; reload the runtime',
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

  for (const [screenId, rows] of Object.entries(source.widgetsByScreen ?? {})) {
    const visible = filterWidgetsForRole(
      Array.isArray(rows) ? rows : [],
      roleId,
    );
    widgetsByScreen[screenId] = visible;
    visible.forEach((row) => visibleWidgetIds.add(row.id));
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
  };
}
