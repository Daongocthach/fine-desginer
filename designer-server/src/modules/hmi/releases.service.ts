import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { collectReferences, convertLegacyScreen, type ComponentVersionRecord, type Issue, type LegacyWidget, type ScreenDocument } from '../../hmi-core';
import { ComponentLibraryService, hasPermission } from './component-library.service';
import { DocumentsService } from './documents.service';
import { invalid } from './hmi-errors';

export const RELEASE_FORMAT = 2;

export interface ReleaseSnapshotV2 {
  format: 2;
  project: { id: string; name: string; screenWidth: number; screenHeight: number; defaultScreenId: string };
  screens: Array<{ id: string; projectId: string; type: string; name: string; isStartup: boolean; width: number; height: number; background: string | null; config: Prisma.JsonValue }>;
  documents: Record<string, ScreenDocument>;
  /** Exactly the component versions the documents reference (immutable copies). */
  components: Record<string, ComponentVersionRecord>;
  assets: Record<string, string>;
  writableTagIds: string[];
  /** Legacy runtime compatibility (widget rows per screen); not used by the document renderer. */
  widgetsByScreen: Record<string, unknown[]>;
  languages: unknown[];
  translations: unknown[];
  codeAssets: unknown[];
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
  ) {}

  async publish(projectId: string, user: AuthUser, options: { publishDraftComponents?: boolean; note?: string } = {}) {
    return this.prisma.$transaction(
      async (tx) => {
        // Serialize publishes of one project.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${projectId}))`;
        const project = await tx.project.findUniqueOrThrow({
          where: { id: projectId },
          include: {
            screens: { orderBy: [{ isStartup: 'desc' }, { createdAt: 'asc' }] },
            languages: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] },
            codeAssets: { orderBy: { createdAt: 'asc' } },
          },
        });
        const startup = project.screens.find((screen) => screen.isStartup);
        if (!startup) throw new BadRequestException('Project must have a startup screen before publishing');

        const documents: Record<string, ScreenDocument> = {};
        for (const screen of project.screens) documents[screen.id] = (await this.documents.load(screen.id, tx)).document;

        // Draft components used by documents: publish them first (if allowed) or refuse.
        const refs = Object.values(documents).flatMap((document) => collectReferences(document.nodes).components);
        const resolved = await this.components.resolve(projectId, refs, tx);
        const drafts = resolved.records.filter((record) => record.status === 'DRAFT');
        if (drafts.length) {
          if (!options.publishDraftComponents) {
            throw invalid(
              'Screens use draft components; publish them or enable "publish draft components"',
              drafts.map((record) => ({ path: 'components', message: `${record.name} v${record.version} is a draft`, severity: 'error' as const })),
            );
          }
          if (!hasPermission(user, 'components.publish')) throw new ForbiddenException('Missing permission components.publish to publish draft components');
          // Leaf components first so composites see published dependencies.
          const ordered = [...drafts].sort((a, b) => Number(a.source.kind === 'composite') - Number(b.source.kind === 'composite'));
          for (const record of ordered) await this.components.publish(projectId, record.definitionId, record.version, user, tx);
        }

        const issues: Issue[] = [];
        const components: Record<string, ComponentVersionRecord> = {};
        const writable = new Set<string>();
        const assetIds = new Set<string>();
        for (const screen of project.screens) {
          const document = documents[screen.id];
          const checked = await this.documents.check(projectId, { ...document, revision: 0 }, tx, { forRelease: true });
          for (const issue of checked.issues) if (issue.severity === 'error') issues.push({ ...issue, path: `${screen.name}: ${issue.path}` });
          for (const record of checked.records) components[`${record.definitionId}@${record.version}`] = { ...record, status: 'PUBLISHED' };
          const references = collectReferences(document.nodes);
          references.writableTagIds.forEach((id) => writable.add(id));
          references.assetIds.forEach((id) => assetIds.add(id));
        }
        if (issues.length) throw invalid('The project cannot be published', issues);
        const assets = assetIds.size
          ? Object.fromEntries((await tx.projectAsset.findMany({ where: { projectId, id: { in: [...assetIds] } }, select: { id: true, url: true } })).map((row) => [row.id, row.url]))
          : {};
        const translations = await tx.widgetTranslation.findMany({ where: { projectId } });
        // Compatibility for the legacy runtime page, which renders widget rows.
        const widgetRows = await tx.widget.findMany({
          where: { screen: { projectId } },
          include: { definition: { select: { type: true, name: true, category: true, icon: true } }, bindings: true, actions: true },
          orderBy: [{ zIndex: 'asc' }, { createdAt: 'asc' }],
        });
        const widgetsByScreen: Record<string, unknown[]> = Object.fromEntries(project.screens.map((screen) => [screen.id, []]));
        for (const row of widgetRows) widgetsByScreen[row.screenId]?.push(JSON.parse(JSON.stringify(row)));
        const latest = await tx.projectPublication.findFirst({ where: { projectId }, orderBy: { sequence: 'desc' }, select: { sequence: true } });
        const sequence = (latest?.sequence ?? 0) + 1;
        const snapshot: ReleaseSnapshotV2 = {
          format: 2,
          project: { id: project.id, name: project.name, screenWidth: project.screenWidth, screenHeight: project.screenHeight, defaultScreenId: startup.id },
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
          codeAssets: JSON.parse(JSON.stringify(project.codeAssets)) as unknown[],
        };
        const publishedAt = new Date();
        const publication = await tx.projectPublication.create({
          data: {
            projectId,
            sequence,
            version: `1.0.${sequence - 1}`,
            format: RELEASE_FORMAT,
            note: options.note?.trim().slice(0, 500) || null,
            createdById: user.id,
            snapshot: snapshot as unknown as Prisma.InputJsonValue,
            createdAt: publishedAt,
          },
        });
        await tx.project.update({ where: { id: projectId }, data: { publishedAt, activePublicationId: publication.id } });
        return { id: publication.id, sequence, version: publication.version, format: RELEASE_FORMAT, createdAt: publishedAt.toISOString(), active: true };
      },
      { timeout: 60_000, isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
    );
  }

  async list(projectId: string) {
    const [project, releases] = await Promise.all([
      this.prisma.project.findUniqueOrThrow({ where: { id: projectId }, select: { activePublicationId: true } }),
      this.prisma.projectPublication.findMany({
        where: { projectId },
        orderBy: { sequence: 'desc' },
        select: { id: true, sequence: true, version: true, format: true, note: true, createdById: true, createdAt: true },
        take: 100,
      }),
    ]);
    const activeId = project.activePublicationId ?? releases[0]?.id;
    return releases.map((release) => ({ ...release, active: release.id === activeId }));
  }

  /** Rollback / roll forward: makes an existing release the one served to runtime. */
  async activate(projectId: string, releaseId: string) {
    const release = await this.prisma.projectPublication.findFirst({ where: { id: releaseId, projectId }, select: { id: true, version: true } });
    if (!release) throw new NotFoundException('Release not found');
    await this.prisma.project.update({ where: { id: projectId }, data: { activePublicationId: release.id } });
    return { id: release.id, version: release.version, active: true };
  }

  /** The release served to runtime: the activated one, or the latest. */
  async active(projectId: string) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId }, select: { activePublicationId: true } });
    if (!project) throw new NotFoundException('Project not found');
    const publication = project.activePublicationId
      ? await this.prisma.projectPublication.findUnique({ where: { id: project.activePublicationId } })
      : await this.prisma.projectPublication.findFirst({ where: { projectId }, orderBy: { sequence: 'desc' } });
    if (!publication) throw new BadRequestException('Project has not been published');
    return { ...publication, snapshot: await this.withScreenOwnership(publication.projectId, publication.snapshot) };
  }

  /**
   * Early format-2 releases stored screens without `projectId`/`type`, which
   * runtime needs to accept the screen and its popups. Fill them in when serving.
   */
  private async withScreenOwnership(projectId: string, snapshot: Prisma.JsonValue): Promise<Prisma.JsonValue> {
    const value = snapshot as { screens?: Array<Record<string, unknown>> } | null;
    if (!value || !Array.isArray(value.screens) || value.screens.every((screen) => screen.projectId && screen.type)) return snapshot;
    const ids = value.screens.map((screen) => screen.id).filter((id): id is string => typeof id === 'string');
    const rows = await this.prisma.screen.findMany({ where: { projectId, id: { in: ids } }, select: { id: true, type: true } });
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
    if (snapshot.format === 2) ids = new Set((snapshot.writableTagIds as string[] | undefined) ?? []);
    else {
      // Format 1 (legacy widgets): derive the same set through the converter.
      ids = new Set();
      const widgetsByScreen = (snapshot.widgetsByScreen ?? {}) as Record<string, LegacyWidget[]>;
      for (const [screenId, widgets] of Object.entries(widgetsByScreen)) {
        const { document } = convertLegacyScreen({ id: screenId, width: 1, height: 1 }, widgets);
        collectReferences(document.nodes).writableTagIds.forEach((id) => ids.add(id));
      }
    }
    if (this.writableCache.size > 200) this.writableCache.clear();
    this.writableCache.set(publication.id, ids);
    return ids;
  }
}
