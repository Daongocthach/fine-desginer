import { migrateRetiredEquipment } from '../../hmi-core/retired-equipment';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import {
  actionTagReferences,
  collectReferences,
  convertLegacyScreen,
  framePopupInstanceRows,
  popupInstanceRows,
  runScriptTarget,
  scriptFunctionNames,
  scriptImportGraph,
  type ComponentVersionRecord,
  type Issue,
  type LegacyWidget,
  type ScreenDocument,
} from '../../hmi-core';
import {
  ComponentLibraryService,
  hasPermission,
} from './component-library.service';
import { DocumentsService } from './documents.service';
import { invalid } from './hmi-errors';
import { ReleaseBuildSignal } from './release-build-signal';
import { collectPackageData } from './release-package-data';
import {
  buildRuntimeAccessPolicy,
  type RuntimeAccessPolicy,
} from '../runtime/runtime-access-policy';
import { allowedRoleIds } from '../runtime/widget-access';

export const RELEASE_FORMAT = 2;

export type ReleaseStatus =
  'QUEUED' | 'BUILDING' | 'READY' | 'FAILED' | 'LEGACY';
/** Releases runtime may serve; LEGACY ones are served with the shared Runtime template. */
export const SERVABLE_STATUSES: string[] = ['READY', 'LEGACY'];
export const PENDING_STATUSES: string[] = ['QUEUED', 'BUILDING'];

/** Release (job) fields returned to the designer; never the snapshot or package data. */
export const RELEASE_SELECT = {
  id: true,
  projectId: true,
  sequence: true,
  version: true,
  format: true,
  note: true,
  createdById: true,
  createdAt: true,
  status: true,
  buildAttempts: true,
  buildError: true,
  buildQueuedAt: true,
  buildStartedAt: true,
  buildFinishedAt: true,
  runtimeVersion: true,
  artifactSize: true,
} satisfies Prisma.ProjectPublicationSelect;
type ReleaseRow = Prisma.ProjectPublicationGetPayload<{
  select: typeof RELEASE_SELECT;
}>;

/** What runtime receives: the snapshot, without the package data used for export. */
const PUBLIC_RELEASE_SELECT = {
  id: true,
  projectId: true,
  sequence: true,
  version: true,
  format: true,
  note: true,
  status: true,
  createdAt: true,
  snapshot: true,
} satisfies Prisma.ProjectPublicationSelect;

export interface ReleaseSnapshotV2 {
  format: 2;
  project: {
    id: string;
    name: string;
    screenWidth: number;
    screenHeight: number;
    defaultScreenId: string;
  };
  screens: Array<{
    id: string;
    projectId: string;
    type: string;
    name: string;
    isStartup: boolean;
    width: number;
    height: number;
    background: string | null;
    config: Prisma.JsonValue;
  }>;
  documents: Record<string, ScreenDocument>;
  /** Exactly the component versions the documents reference (immutable copies). */
  components: Record<string, ComponentVersionRecord>;
  assets: Record<string, string>;
  writableTagIds: string[];
  /** Legacy runtime compatibility (widget rows per screen); not used by the document renderer. */
  widgetsByScreen: Record<string, unknown[]>;
  languages: unknown[];
  translations: unknown[];
  /** Project glossary (absent in releases published before it). */
  glossary?: unknown[];
  codeAssets: unknown[];
  /** Screen- and project-level event handlers (absent in releases published before them). */
  eventHandlers?: unknown[];
  /** Runtime roles, permissions, registration and token rules (absent in releases published before them). */
  runtimeAccess?: RuntimeAccessPolicy;
}

/**
 * Releases: immutable snapshots of every screen document plus the exact
 * component versions they use. Runtime only reads the active release, so
 * draft and library edits never change what is running. Rollback activates
 * an earlier release.
 */
@Injectable()
export class ReleasesService {
  private readonly writableCache = new Map<string, Set<string>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly documents: DocumentsService,
    private readonly components: ComponentLibraryService,
    private readonly signal: ReleaseBuildSignal = new ReleaseBuildSignal(),
    @Optional() private readonly audit?: AuditService,
  ) {}

  /**
   * Validates the project and fixes an immutable snapshot plus everything its
   * build needs, then queues the build. The release becomes active only when
   * its dist is READY (see ReleaseBuildWorker).
   */
  async publish(
    projectId: string,
    user: AuthUser,
    options: { publishDraftComponents?: boolean; note?: string } = {},
  ) {
    const release = await this.prisma.$transaction(
      async (tx) => {
        // Serialize publishes of one project.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${projectId}))`;
        const project = await tx.project.findUniqueOrThrow({
          where: { id: projectId },
          include: {
            screens: { orderBy: [{ isStartup: 'desc' }, { createdAt: 'asc' }] },
            languages: {
              orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
            },
            codeAssets: { orderBy: { createdAt: 'asc' } },
            eventHandlers: {
              orderBy: [
                { event: 'asc' },
                { sortOrder: 'asc' },
                { createdAt: 'asc' },
              ],
            },
          },
        });
        const startup = project.screens.find((screen) => screen.isStartup);
        if (!startup)
          throw new BadRequestException(
            'Project must have a startup screen before publishing',
          );

        const documents: Record<string, ScreenDocument> = {};
        for (const screen of project.screens)
          documents[screen.id] = (
            await this.documents.load(screen.id, tx)
          ).document;

        // Draft components used by documents: publish them first (if allowed) or refuse.
        const refs = Object.values(documents).flatMap(
          (document) => collectReferences(document.nodes).components,
        );
        const resolved = await this.components.resolve(projectId, refs, tx);
        const drafts = resolved.records.filter(
          (record) => record.status === 'DRAFT',
        );
        if (drafts.length) {
          if (!options.publishDraftComponents) {
            throw invalid(
              'Screens use draft components; publish them or enable "publish draft components"',
              drafts.map((record) => ({
                path: 'components',
                message: `${record.name} v${record.version} is a draft`,
                severity: 'error' as const,
              })),
            );
          }
          if (!hasPermission(user, 'components.publish'))
            throw new ForbiddenException(
              'Missing permission components.publish to publish draft components',
            );
          // Leaf components first so composites see published dependencies.
          const ordered = [...drafts].sort(
            (a, b) =>
              Number(a.source.kind === 'composite') -
              Number(b.source.kind === 'composite'),
          );
          for (const record of ordered)
            await this.components.publish(
              projectId,
              record.definitionId,
              record.version,
              user,
              tx,
            );
        }

        const issues: Issue[] = [];
        const components: Record<string, ComponentVersionRecord> = {};
        const writable = new Set<string>();
        const assetIds = new Set<string>();
        for (const screen of project.screens) {
          const document = documents[screen.id];
          const checked = await this.documents.check(
            projectId,
            { ...document, revision: 0 },
            tx,
            { forRelease: true },
          );
          for (const issue of checked.issues)
            if (issue.severity === 'error')
              issues.push({ ...issue, path: `${screen.name}: ${issue.path}` });
          for (const record of checked.records)
            components[`${record.definitionId}@${record.version}`] = {
              ...record,
              status: 'PUBLISHED',
            };
          const references = collectReferences(document.nodes);
          references.writableTagIds.forEach((id) => writable.add(id));
          references.assetIds.forEach((id) => assetIds.add(id));
        }
        // Screen / project event handlers: scripts must exist and export the function.
        issues.push(
          ...releaseHandlerIssues(
            project.eventHandlers,
            project.codeAssets,
            project.screens,
          ),
        );
        // Viewers who may not open a screen are sent to the sign-in screen: it must be open to everyone.
        const loginScreen = project.screens.find(
          (screen) => screen.id === project.runtimeLoginScreenId,
        );
        if (loginScreen && allowedRoleIds(loginScreen.config) !== undefined)
          issues.push({
            path: 'runtimeAccess.loginScreenId',
            message: `Sign-in screen "${loginScreen.name}" must be open to every role`,
            severity: 'error',
          });
        const handlerReferences = actionTagReferences(project.eventHandlers);
        handlerReferences.writableTagIds.forEach((id) => writable.add(id));
        if (issues.length)
          throw invalid('The project cannot be published', issues);
        const assets = assetIds.size
          ? Object.fromEntries(
              (
                await tx.projectAsset.findMany({
                  where: { projectId, id: { in: [...assetIds] } },
                  select: { id: true, url: true },
                })
              ).map((row) => [row.id, row.url]),
            )
          : {};
        const translations = await tx.widgetTranslation.findMany({
          where: { projectId },
        });
        const glossary = await tx.projectGlossaryTerm.findMany({
          where: { projectId },
          orderBy: [{ sortOrder: 'asc' }, { key: 'asc' }],
        });
        // Compatibility for the legacy runtime page, which renders widget rows.
        const widgetRows = await tx.widget.findMany({
          where: { screen: { projectId } },
          include: {
            definition: {
              select: { type: true, name: true, category: true, icon: true },
            },
            bindings: true,
            actions: true,
          },
          orderBy: [{ zIndex: 'asc' }, { createdAt: 'asc' }],
        });
        const widgetsByScreen: Record<string, unknown[]> = Object.fromEntries(
          project.screens.map((screen) => [screen.id, []]),
        );
        for (const row of widgetRows)
          widgetsByScreen[row.screenId]?.push(
            JSON.parse(
              JSON.stringify(
                migrateRetiredEquipment({
                  ...row,
                  config: (row.config ?? {}) as Record<string, unknown>,
                }),
              ),
            ),
          );
        // Parameterized popups write the tags their openers pass as well.
        for (const screen of project.screens) {
          const instances = popupInstanceRows(
            (widgetsByScreen[screen.id] ?? []) as LegacyWidget[],
          );
          if (!instances.length) continue;
          const { document } = convertLegacyScreen(
            {
              id: screen.id,
              width: screen.width || 1,
              height: screen.height || 1,
            },
            instances,
          );
          collectReferences(document.nodes).writableTagIds.forEach((id) =>
            writable.add(id),
          );
        }
        // …including popups of a master screen opened from the screens it frames.
        for (const [screenId, rows] of Object.entries(
          framePopupInstanceRows(
            project.screens,
            widgetsByScreen as Record<string, LegacyWidget[]>,
          ),
        )) {
          const screen = project.screens.find((item) => item.id === screenId);
          const { document } = convertLegacyScreen(
            {
              id: screenId,
              width: screen?.width || 1,
              height: screen?.height || 1,
            },
            rows,
          );
          collectReferences(document.nodes).writableTagIds.forEach((id) =>
            writable.add(id),
          );
        }
        const latest = await tx.projectPublication.findFirst({
          where: { projectId },
          orderBy: { sequence: 'desc' },
          select: { sequence: true },
        });
        const sequence = (latest?.sequence ?? 0) + 1;
        const snapshot: ReleaseSnapshotV2 = {
          format: 2,
          project: {
            id: project.id,
            name: project.name,
            screenWidth: project.screenWidth,
            screenHeight: project.screenHeight,
            defaultScreenId: startup.id,
          },
          screens: project.screens.map((screen) => ({
            id: screen.id,
            // Runtime checks that screens and popups belong to the project and are of the right type.
            projectId: screen.projectId,
            type: screen.type,
            name: screen.name,
            isStartup: screen.isStartup,
            width: screen.width,
            height: screen.height,
            background: screen.background,
            config: screen.config,
          })),
          documents,
          components,
          assets,
          writableTagIds: [...writable].sort(),
          widgetsByScreen,
          languages: JSON.parse(JSON.stringify(project.languages)) as unknown[],
          translations: JSON.parse(JSON.stringify(translations)) as unknown[],
          glossary: glossary.map((term) => ({
            key: term.key,
            texts: term.texts,
          })) as unknown[],
          // Only the code the release runs: referenced scripts/HTML and the scripts they import.
          codeAssets: JSON.parse(
            JSON.stringify(
              releaseCodeAssets(
                project.codeAssets,
                widgetRows,
                project.eventHandlers,
              ),
            ),
          ) as unknown[],
          eventHandlers: JSON.parse(
            JSON.stringify(project.eventHandlers),
          ) as unknown[],
          runtimeAccess: await buildRuntimeAccessPolicy(tx, projectId),
        };
        // Everything the build and the package need is fixed here, in the same
        // transaction as the snapshot; the build never reads the draft.
        const packageData = await collectPackageData(tx, projectId, snapshot);
        const createdAt = new Date();
        // A newer publish supersedes older pending builds: they may still finish but never activate.
        await tx.projectPublication.updateMany({
          where: {
            projectId,
            status: { in: PENDING_STATUSES },
            activateOnReady: true,
          },
          data: { activateOnReady: false },
        });
        const publication = await tx.projectPublication.create({
          data: {
            projectId,
            sequence,
            version: `1.0.${sequence - 1}`,
            format: RELEASE_FORMAT,
            note: options.note?.trim().slice(0, 500) || null,
            createdById: user.id,
            snapshot: snapshot as unknown as Prisma.InputJsonValue,
            packageData: packageData as unknown as Prisma.InputJsonValue,
            status: 'QUEUED',
            activateOnReady: true,
            buildQueuedAt: createdAt,
            createdAt,
          },
          select: RELEASE_SELECT,
        });
        // Runtime keeps serving the current release until this build is READY.
        return publication;
      },
      {
        timeout: 60_000,
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
      },
    );
    this.signal.notify();
    this.audit?.log({
      action: 'release.publish',
      projectId,
      userId: user.id,
      actor: user.username,
      target: release.id,
      detail: { version: release.version, note: options.note },
    });
    return this.toRelease(release, false);
  }

  /** Release (= build job) of a project. */
  async get(projectId: string, releaseId: string) {
    const [release, activeId] = await Promise.all([
      this.prisma.projectPublication.findFirst({
        where: { id: releaseId, projectId },
        select: RELEASE_SELECT,
      }),
      this.activeId(projectId),
    ]);
    if (!release) throw new NotFoundException('Release not found');
    return this.toRelease(release, release.id === activeId);
  }

  /**
   * Queues the build of a release that has no dist: LEGACY releases (published
   * before release builds) and FAILED ones. READY releases are immutable.
   */
  async rebuild(projectId: string, releaseId: string) {
    const release = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${projectId}))`;
      const current = await tx.projectPublication.findFirst({
        where: { id: releaseId, projectId },
        select: { id: true, status: true, sequence: true },
      });
      if (!current) throw new NotFoundException('Release not found');
      if (current.status !== 'LEGACY' && current.status !== 'FAILED')
        throw new ConflictException({
          message: `A ${current.status} release cannot be built again`,
          code: 'RELEASE_NOT_REBUILDABLE',
        });
      // A failed latest publish activates once built; an older or legacy release only gets its dist.
      const newer = await tx.projectPublication.count({
        where: { projectId, sequence: { gt: current.sequence } },
      });
      return tx.projectPublication.update({
        where: { id: releaseId },
        data: {
          status: 'QUEUED',
          activateOnReady: current.status === 'FAILED' && newer === 0,
          buildAttempts: 0,
          buildError: null,
          buildQueuedAt: new Date(),
          buildStartedAt: null,
          buildFinishedAt: null,
          buildLeaseUntil: null,
          buildWorker: null,
        },
        select: RELEASE_SELECT,
      });
    });
    this.signal.notify();
    return this.toRelease(
      release,
      release.id === (await this.activeId(projectId)),
    );
  }

  private toRelease(release: ReleaseRow, active: boolean) {
    return {
      ...release,
      artifactSize:
        release.artifactSize === null ? null : Number(release.artifactSize),
      active,
      exportable: release.status === 'READY',
    };
  }

  /** Id of the release runtime serves: the activated one, else the latest servable release. */
  async activeId(projectId: string): Promise<string | null> {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { activePublicationId: true },
    });
    if (!project) throw new NotFoundException('Project not found');
    if (project.activePublicationId) return project.activePublicationId;
    const latest = await this.prisma.projectPublication.findFirst({
      where: { projectId, status: { in: SERVABLE_STATUSES } },
      orderBy: { sequence: 'desc' },
      select: { id: true },
    });
    return latest?.id ?? null;
  }

  async list(projectId: string) {
    const [activeId, releases] = await Promise.all([
      this.activeId(projectId),
      this.prisma.projectPublication.findMany({
        where: { projectId },
        orderBy: { sequence: 'desc' },
        select: RELEASE_SELECT,
        take: 100,
      }),
    ]);
    return releases.map((release) =>
      this.toRelease(release, release.id === activeId),
    );
  }

  /**
   * Rollback / roll forward: makes an existing READY (or LEGACY) release the one
   * served to runtime. Pending builds no longer activate when they finish, so a
   * rollback is not undone by an older job.
   */
  async activate(projectId: string, releaseId: string) {
    const release = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${projectId}))`;
      const found = await tx.projectPublication.findFirst({
        where: { id: releaseId, projectId },
        select: { id: true, version: true, status: true },
      });
      if (!found) throw new NotFoundException('Release not found');
      if (!SERVABLE_STATUSES.includes(found.status))
        throw new ConflictException({
          message: `Only a READY release can be activated (this one is ${found.status})`,
          code: 'RELEASE_NOT_READY',
        });
      await tx.projectPublication.updateMany({
        where: { projectId, status: { in: PENDING_STATUSES } },
        data: { activateOnReady: false },
      });
      await tx.project.update({
        where: { id: projectId },
        data: { activePublicationId: found.id },
      });
      return found;
    });
    this.audit?.log({
      action: 'release.activate',
      projectId,
      target: release.id,
      detail: { version: release.version },
    });
    return {
      id: release.id,
      version: release.version,
      status: release.status,
      active: true,
    };
  }

  /** The release served to runtime: the activated one, or the latest servable one. */
  async active(projectId: string) {
    const id = await this.activeId(projectId);
    const publication = id
      ? await this.prisma.projectPublication.findUnique({
          where: { id },
          select: PUBLIC_RELEASE_SELECT,
        })
      : null;
    if (!publication)
      throw new BadRequestException('Project has not been published');
    return {
      ...publication,
      snapshot: await this.withScreenOwnership(
        publication.projectId,
        publication.snapshot,
      ),
    };
  }

  /**
   * Early format-2 releases stored screens without `projectId`/`type`, which
   * runtime needs to accept the screen and its popups. Fill them in when serving.
   */
  private async withScreenOwnership(
    projectId: string,
    snapshot: Prisma.JsonValue,
  ): Promise<Prisma.JsonValue> {
    const value = snapshot as {
      screens?: Array<Record<string, unknown>>;
    } | null;
    if (
      !value ||
      !Array.isArray(value.screens) ||
      value.screens.every((screen) => screen.projectId && screen.type)
    )
      return snapshot;
    const ids = value.screens
      .map((screen) => screen.id)
      .filter((id): id is string => typeof id === 'string');
    const rows = await this.prisma.screen.findMany({
      where: { projectId, id: { in: ids } },
      select: { id: true, type: true },
    });
    const typeById = new Map(rows.map((row) => [row.id, row.type]));
    return {
      ...value,
      screens: value.screens.map((screen) => ({
        ...screen,
        projectId: screen.projectId ?? projectId,
        type: screen.type ?? typeById.get(screen.id as string) ?? 'PAGE',
      })),
    } as Prisma.JsonValue;
  }

  /** Tags that the active release may write (write actions and write bindings). */
  async writableTagIds(projectId: string): Promise<Set<string>> {
    const publication = await this.active(projectId).catch(() => null);
    if (!publication) return new Set();
    const cached = this.writableCache.get(publication.id);
    if (cached) return cached;
    const snapshot = publication.snapshot as Record<string, unknown>;
    let ids: Set<string>;
    if (snapshot.format === 2)
      ids = new Set((snapshot.writableTagIds as string[] | undefined) ?? []);
    else {
      // Format 1 (legacy widgets): derive the same set through the converter.
      ids = new Set();
      const widgetsByScreen = (snapshot.widgetsByScreen ?? {}) as Record<
        string,
        LegacyWidget[]
      >;
      for (const [screenId, widgets] of Object.entries(widgetsByScreen)) {
        const { document } = convertLegacyScreen(
          { id: screenId, width: 1, height: 1 },
          widgets,
        );
        collectReferences(document.nodes).writableTagIds.forEach((id) =>
          ids.add(id),
        );
      }
    }
    if (this.writableCache.size > 200) this.writableCache.clear();
    this.writableCache.set(publication.id, ids);
    return ids;
  }
}

type CodeAssetRow = { id: string; kind: string; name: string; source: string };

/**
 * Code assets a release needs: scripts called by RUN_SCRIPT (widget actions,
 * event handlers, legacy `scriptAssetId`), linked legacy HTML, and every
 * script they import (directly or not).
 */
export function releaseCodeAssets<T extends CodeAssetRow>(
  assets: readonly T[],
  widgets: ReadonlyArray<{
    config: unknown;
    actions?: ReadonlyArray<{ action: string; config: unknown }>;
  }>,
  handlers: ReadonlyArray<{ action: string; config: unknown }>,
): T[] {
  const used = new Set<string>();
  for (const widget of widgets) {
    const config = (widget.config ?? {}) as Record<string, unknown>;
    for (const key of ['scriptAssetId', 'htmlAssetId'])
      if (typeof config[key] === 'string') used.add(config[key] as string);
    for (const action of widget.actions ?? []) {
      const target = runScriptTarget(action);
      if (target) used.add(target.assetId);
    }
  }
  for (const handler of handlers) {
    const target = runScriptTarget(handler);
    if (target) used.add(target.assetId);
  }
  const scripts = assets.filter((asset) => asset.kind === 'SCRIPT');
  const { edges } = scriptImportGraph(scripts);
  const queue = [...used];
  while (queue.length) {
    const id = queue.pop()!;
    for (const next of edges.get(id) ?? [])
      if (!used.has(next)) {
        used.add(next);
        queue.push(next);
      }
  }
  return assets.filter((asset) => used.has(asset.id));
}

/** Publish errors of screen / project event handlers calling scripts. */
export function releaseHandlerIssues(
  handlers: ReadonlyArray<{
    id: string;
    screenId: string | null;
    event: string;
    action: string;
    config: unknown;
  }>,
  assets: readonly CodeAssetRow[],
  screens: ReadonlyArray<{ id: string; name: string }>,
): Issue[] {
  const issues: Issue[] = [];
  const scripts = new Map(
    assets
      .filter((asset) => asset.kind === 'SCRIPT')
      .map((asset) => [asset.id, asset]),
  );
  for (const handler of handlers) {
    const target = runScriptTarget(handler);
    if (!target) continue;
    const scope = handler.screenId
      ? (screens.find((screen) => screen.id === handler.screenId)?.name ??
        handler.screenId)
      : 'Project';
    const path = `${scope}: event handler ${handler.event}`;
    const asset = scripts.get(target.assetId);
    if (!asset)
      issues.push({
        path,
        message: `Script ${target.assetId} is not a script of this project`,
        severity: 'error',
      });
    else if (!scriptFunctionNames(asset.source).includes(target.function))
      issues.push({
        path,
        message: `Script "${asset.name}" does not export a function "${target.function}"`,
        severity: 'error',
      });
  }
  return issues;
}
