import { migrateEquipmentDocument } from '../../hmi-core/retired-equipment';
import { withoutRetiredActions } from '../../hmi-core/runtime-retired';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { validateWidgetCode } from '../../common/validation/widget-code';
import { PrismaService } from '../../database/prisma.service';
import {
  collectReferences,
  convertLegacyScreen,
  createResolver,
  isUuid,
  SCREEN_DOCUMENT_SCHEMA_VERSION,
  textTemplateProblems,
  validateDocument,
  type ComponentVersionRecord,
  type ConversionReport,
  type DocNode,
  type Issue,
  type JsonValue,
  type LegacyWidget,
  type ScreenDocument,
} from '../../hmi-core';
import { ComponentLibraryService } from './component-library.service';
import { invalid } from './hmi-errors';
import {
  applyDocumentSourceTexts,
  CODE_KEYS,
  projectDocument,
  projectedWidgetConfig,
} from './document-projection';
import { documentScriptIssues } from './document-script-issues';
export { projectedActions } from './document-projection';

import { persistScreenDocument } from './document-persistence';

type Tx = Prisma.TransactionClient;

export const MAX_DOCUMENT_JSON_LENGTH = 5 * 1024 * 1024;

export interface LoadedDocument {
  document: ScreenDocument;
  revision: number;
  /** True when the document was converted from legacy widget rows and not saved yet. */
  converted: boolean;
  conversionReport?: ConversionReport;
  projectId: string;
}

export interface CheckedDocument {
  issues: Issue[];
  records: ComponentVersionRecord[];
}

function stripDocumentRetiredActions(document: ScreenDocument): ScreenDocument {
  if (!document?.nodes) return document;
  for (const node of Object.values(document.nodes)) {
    if (node.actions) {
      node.actions = withoutRetiredActions(node.actions);
    }
    if (Array.isArray(node.meta?.legacyActions)) {
      node.meta.legacyActions = withoutRetiredActions(
        node.meta.legacyActions as Array<{ action?: unknown; type?: unknown }>,
      ) as JsonValue;
    }
  }
  return document;
}

/**
 * Draft ScreenDocuments: loading (with lazy legacy conversion), validation of
 * structure and references, optimistic-concurrency saves and the derived
 * projection into widgets/widget_bindings/widget_actions.
 */
@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly components: ComponentLibraryService,
  ) {}

  async load(
    screenId: string,
    db: Tx | PrismaService = this.prisma,
  ): Promise<LoadedDocument> {
    const screen = await db.screen.findUnique({
      where: { id: screenId },
      select: {
        id: true,
        projectId: true,
        width: true,
        height: true,
        background: true,
        document: true,
      },
    });
    if (!screen) throw new NotFoundException('Screen not found');
    if (screen.document) {
      const document = stripDocumentRetiredActions(
        migrateEquipmentDocument(
          screen.document.document as unknown as ScreenDocument,
        ),
      );
      // Screen size is owned by the project/screen row.
      return {
        document: {
          ...document,
          revision: screen.document.revision,
          screen: {
            ...document.screen,
            width: screen.width,
            height: screen.height,
          },
        },
        revision: screen.document.revision,
        converted: false,
        projectId: screen.projectId,
      };
    }
    const widgets = await db.widget.findMany({
      where: { screenId },
      include: { bindings: true, actions: true },
      orderBy: [{ zIndex: 'asc' }, { createdAt: 'asc' }],
    });
    const { document, report } = convertLegacyScreen(
      {
        id: screen.id,
        width: screen.width,
        height: screen.height,
        background: screen.background,
      },
      widgets.map(
        (widget) =>
          ({
            ...widget,
            actions: withoutRetiredActions(widget.actions),
            createdAt: widget.createdAt,
          }) as unknown as LegacyWidget,
      ),
    );
    return {
      document: { ...document, revision: 0 },
      revision: 0,
      converted: true,
      conversionReport: report,
      projectId: screen.projectId,
    };
  }

  /** Structural validation plus reference checks against the project. */
  async check(
    projectId: string,
    document: ScreenDocument,
    db: Tx | PrismaService = this.prisma,
    options: { forRelease?: boolean } = {},
  ): Promise<CheckedDocument> {
    document = stripDocumentRetiredActions(migrateEquipmentDocument(document));
    if (!document || typeof document !== 'object' || !document.nodes)
      throw new BadRequestException('document is required');
    if (JSON.stringify(document).length > MAX_DOCUMENT_JSON_LENGTH)
      throw new BadRequestException('Document is too large');
    const references = collectReferences(document.nodes);
    const { records, missing } = await this.components.resolve(
      projectId,
      references.components,
      db,
    );
    const resolver = createResolver(records);
    const issues = validateDocument(document, { resolver });
    // Instance ids are also the ids of projected widget rows and translations.
    for (const id of Object.keys(document.nodes)) {
      if (id !== document.rootId && !isUuid(id))
        issues.push({
          path: `nodes.${id}`,
          message: 'Node ids must be UUIDs',
          severity: 'error',
        });
    }
    for (const ref of missing)
      issues.push({
        path: 'components',
        message: `Component ${ref.id}@${ref.version} is not available in this project`,
        severity: 'error',
      });
    if (options.forRelease) {
      for (const record of records) {
        if (record.status === 'DRAFT')
          issues.push({
            path: 'components',
            message: `Component "${record.name}" v${record.version} is a draft`,
            severity: 'error',
          });
      }
    }
    if (references.tagIds.length) {
      const tags = await db.tag.findMany({
        where: { id: { in: references.tagIds } },
        select: { id: true, projectId: true, access: true },
      });
      const byId = new Map(tags.map((tag) => [tag.id, tag]));
      for (const tagId of references.tagIds) {
        const tag = byId.get(tagId);
        if (!tag)
          issues.push({
            path: 'bindings',
            message: `Tag ${tagId} does not exist`,
            severity: options.forRelease ? 'error' : 'warning',
          });
        else if (tag.projectId !== projectId)
          issues.push({
            path: 'bindings',
            message: `Tag ${tagId} belongs to another project`,
            severity: 'error',
          });
      }
      for (const tagId of references.writableTagIds) {
        const tag = byId.get(tagId);
        if (
          tag &&
          tag.projectId === projectId &&
          !['WRITE', 'READ_WRITE'].includes(tag.access.trim().toUpperCase())
        )
          issues.push({
            path: 'actions',
            message: `Tag ${tagId} is read-only and cannot be written`,
            severity: options.forRelease ? 'error' : 'warning',
          });
      }
    }
    if (references.assetIds.length) {
      const assets = await db.projectAsset.findMany({
        where: { id: { in: references.assetIds }, projectId },
        select: { id: true },
      });
      const found = new Set(assets.map((asset) => asset.id));
      for (const id of references.assetIds)
        if (!found.has(id))
          issues.push({
            path: 'assets',
            message: `Asset ${id} is not an asset of this project`,
            severity: 'error',
          });
    }
    const screenTargets = references.screenIds.filter(isUuid);
    if (screenTargets.length) {
      const screens = await db.screen.findMany({
        where: { id: { in: screenTargets } },
        select: { id: true, projectId: true },
      });
      const byId = new Map(screens.map((screen) => [screen.id, screen]));
      // A popup of the master (frame) screen is a popup widget of another screen of the project.
      const unknown = screenTargets.filter((id) => !byId.has(id));
      const framePopups = unknown.length
        ? new Set(
            (
              await db.widget.findMany({
                where: {
                  id: { in: unknown },
                  type: 'POPUP',
                  screen: { projectId },
                },
                select: { id: true },
              })
            ).map((widget) => widget.id),
          )
        : new Set<string>();
      for (const id of screenTargets) {
        const screen = byId.get(id);
        if (!screen && framePopups.has(id)) continue;
        if (!screen)
          issues.push({
            path: 'actions',
            message: `Target screen ${id} does not exist`,
            severity: options.forRelease ? 'error' : 'warning',
          });
        else if (screen.projectId !== projectId)
          issues.push({
            path: 'actions',
            message: `Target screen ${id} belongs to another project`,
            severity: 'error',
          });
      }
    }
    for (const node of Object.values(document.nodes)) {
      for (const problem of textTemplateProblems(node.props?.textTemplate))
        issues.push({
          path: `nodes.${node.id}.props.textTemplate`,
          message: problem,
          severity: 'error',
        });
      if (
        node.props &&
        CODE_KEYS.some((key) => node.props?.[key] !== undefined)
      ) {
        try {
          await validateWidgetCode(
            db,
            projectId,
            node.props as Record<string, unknown>,
          );
        } catch (error) {
          issues.push({
            path: `nodes.${node.id}.props`,
            message:
              error instanceof Error ? error.message : 'Invalid code reference',
            severity: 'error',
          });
        }
      }
    }
    issues.push(
      ...(await documentScriptIssues(
        db,
        projectId,
        document,
        options.forRelease === true,
      )),
    );
    return { issues, records };
  }

  /**
   * Saves a draft with optimistic concurrency: `baseRevision` must equal the
   * stored revision (0 when the screen has no document yet). A mismatch is a
   * 409 with the current revision; nothing is overwritten silently.
   */
  async save(
    screenId: string,
    baseRevision: number,
    input: ScreenDocument,
    userId: string | undefined,
  ) {
    input = stripDocumentRetiredActions(migrateEquipmentDocument(input));
    return this.prisma.$transaction(
      async (tx) => {
        // Same lock order as the widget-list adapter: screen, then document.
        await tx.screen.updateMany({
          where: { id: screenId },
          data: { designVersion: { increment: 0 } },
        });
        const screen = await tx.screen.findUnique({
          where: { id: screenId },
          select: {
            id: true,
            projectId: true,
            width: true,
            height: true,
            document: { select: { revision: true, document: true } },
          },
        });
        if (!screen) throw new NotFoundException('Screen not found');
        const currentRevision = screen.document?.revision ?? 0;
        if (baseRevision !== currentRevision) {
          throw new ConflictException({
            message: 'The screen was changed by another editor',
            code: 'REVISION_CONFLICT',
            currentRevision,
          });
        }
        const revision = currentRevision + 1;
        const document: ScreenDocument = {
          ...input,
          schemaVersion: SCREEN_DOCUMENT_SCHEMA_VERSION,
          revision,
          screen: {
            ...input.screen,
            width: screen.width,
            height: screen.height,
          },
        };
        const checked = await this.check(
          screen.projectId,
          { ...document, revision: 0 },
          tx,
        );
        if (checked.issues.some((issue) => issue.severity === 'error'))
          throw invalid('Document is invalid', checked.issues);
        await persistScreenDocument(
          tx,
          screenId,
          screen.document,
          document,
          userId,
        );
        await tx.screen.update({
          where: { id: screenId },
          data: {
            background: document.screen.background ?? null,
            designVersion: { increment: 1 },
          },
        });
        const previous = screen.document?.document as unknown as
          ScreenDocument | undefined;
        await projectDocument(
          tx,
          screen.projectId,
          screenId,
          previous,
          document,
          checked.records,
        );
        return {
          revision,
          warnings: checked.issues
            .filter((issue) => issue.severity === 'warning')
            .slice(0, 50),
        };
      },
      { timeout: 30_000 },
    );
  }

  /**
   * First document of a screen created by a project import, inside the
   * import's transaction: same validation and projection as a save. Returns
   * the warnings (missing tags...); errors abort the import.
   */
  async importDocument(
    tx: Tx,
    projectId: string,
    screenId: string,
    input: ScreenDocument,
    userId: string,
  ) {
    input = migrateEquipmentDocument(input);
    const screen = await tx.screen.findUniqueOrThrow({
      where: { id: screenId },
      select: { width: true, height: true },
    });
    const document: ScreenDocument = {
      ...input,
      schemaVersion: SCREEN_DOCUMENT_SCHEMA_VERSION,
      revision: 1,
      screen: { ...input.screen, width: screen.width, height: screen.height },
    };
    const checked = await this.check(
      projectId,
      { ...document, revision: 0 },
      tx,
    );
    if (checked.issues.some((issue) => issue.severity === 'error'))
      throw invalid('An imported screen is invalid', checked.issues);
    await tx.screenDocumentRow.create({
      data: {
        screenId,
        document: document as unknown as Prisma.InputJsonValue,
        revision: 1,
        schemaVersion: SCREEN_DOCUMENT_SCHEMA_VERSION,
        updatedById: userId,
      },
    });
    await tx.screen.update({
      where: { id: screenId },
      data: { background: document.screen.background ?? null },
    });
    await projectDocument(
      tx,
      projectId,
      screenId,
      undefined,
      document,
      checked.records,
    );
    return checked.issues.filter((issue) => issue.severity === 'warning');
  }

  /** Config of the projected widget row: translatable props and code references only. */
  projectedConfig(node: DocNode, resolver: ReturnType<typeof createResolver>) {
    return projectedWidgetConfig(node, resolver);
  }

  /** Applies source-text changes made by localization (default-language switch or source edits) to documents. */
  applySourceTexts(
    tx: Tx,
    changes: Array<{ widgetId: string; property: string; value: string }>,
  ) {
    return applyDocumentSourceTexts(tx, changes);
  }
}
