import { migrateEquipmentDocument } from '../../hmi-core/retired-equipment';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, TranslationStatus } from '@prisma/client';
import {
  getStringAtPath,
  setValueAtPath,
} from '../../common/localization/widget-localization';
import { validateWidgetCode } from '../../common/validation/widget-code';
import { PrismaService } from '../../database/prisma.service';
import {
  absolutePosition,
  buildParentIndex,
  collectReferences,
  convertLegacyScreen,
  createResolver,
  isUuid,
  LEGACY_NATIVE_TYPES,
  normalizeActionType,
  normalizeEventName,
  runScriptTarget,
  SCREEN_DOCUMENT_SCHEMA_VERSION,
  scriptFunctionNames,
  textTemplateProblems,
  validateDocument,
  type ComponentVersionRecord,
  type ConversionReport,
  type DocNode,
  type Issue,
  type LegacyWidget,
  type ScreenDocument,
} from '../../hmi-core';
import { ComponentLibraryService } from './component-library.service';
import { invalid } from './hmi-errors';

type Tx = Prisma.TransactionClient;

export const MAX_DOCUMENT_JSON_LENGTH = 5 * 1024 * 1024;
const CODE_KEYS = [
  'htmlSource',
  'htmlFileName',
  'htmlAssetId',
  'scriptAssetId',
  'scriptFunction',
  'scriptEvent',
];
const LOCALIZABLE_KEYS = new Set([
  'text',
  'label',
  'title',
  'placeholder',
  'description',
  'tooltip',
  'unit',
]);
const LEGACY_ACTION: Record<string, string> = {
  navigate: 'NAVIGATE_SCREEN',
  openPopup: 'OPEN_POPUP',
  closePopup: 'CLOSE_POPUP',
  writeTag: 'WRITE_TAG',
};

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
      const document = migrateEquipmentDocument(
        screen.document.document as unknown as ScreenDocument,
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
    document = migrateEquipmentDocument(document);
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
      ...(await this.scriptIssues(
        db,
        projectId,
        document,
        options.forRelease === true,
      )),
    );
    return { issues, records };
  }

  /** RUN_SCRIPT actions (kept in meta.legacyActions) must call an exported function of a script of the project. */
  private async scriptIssues(
    db: Tx | PrismaService,
    projectId: string,
    document: ScreenDocument,
    forRelease: boolean,
  ): Promise<Issue[]> {
    const calls: Array<{ path: string; assetId: string; fn: string }> = [];
    for (const node of Object.values(document.nodes)) {
      const kept = Array.isArray(node.meta?.legacyActions)
        ? node.meta.legacyActions
        : [];
      kept.forEach((item, index) => {
        const target =
          item && typeof item === 'object' && !Array.isArray(item)
            ? runScriptTarget(item as Record<string, unknown>)
            : undefined;
        if (target)
          calls.push({
            path: `nodes.${node.id}.meta.legacyActions[${index}]`,
            assetId: target.assetId,
            fn: target.function,
          });
      });
    }
    if (!calls.length) return [];
    const ids = [...new Set(calls.map((call) => call.assetId).filter(isUuid))];
    const assets = ids.length
      ? await db.projectCodeAsset.findMany({
          where: { id: { in: ids }, projectId, kind: 'SCRIPT' },
          select: { id: true, name: true, source: true },
        })
      : [];
    const byId = new Map(
      assets.map((asset) => [
        asset.id,
        { name: asset.name, names: new Set(scriptFunctionNames(asset.source)) },
      ]),
    );
    const severity = forRelease ? 'error' : 'warning';
    const issues: Issue[] = [];
    for (const call of calls) {
      const asset = byId.get(call.assetId);
      if (!asset)
        issues.push({
          path: call.path,
          message: `Script ${call.assetId} is not a script of this project`,
          severity,
        });
      else if (!asset.names.has(call.fn))
        issues.push({
          path: call.path,
          message: `Script "${asset.name}" does not export a function "${call.fn}"`,
          severity,
        });
    }
    return issues;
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
    input = migrateEquipmentDocument(input);
    return this.prisma.$transaction(
      async (tx) => {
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
        const json = document as unknown as Prisma.InputJsonValue;
        if (screen.document) {
          const claimed = await tx.screenDocumentRow.updateMany({
            where: { screenId, revision: currentRevision },
            data: {
              document: json,
              revision,
              schemaVersion: SCREEN_DOCUMENT_SCHEMA_VERSION,
              updatedById: userId ?? null,
            },
          });
          if (claimed.count !== 1)
            throw new ConflictException({
              message: 'The screen was changed by another editor',
              code: 'REVISION_CONFLICT',
              currentRevision,
            });
        } else {
          // The primary key makes concurrent first saves fail instead of overwriting.
          await tx.screenDocumentRow.create({
            data: {
              screenId,
              document: json,
              revision,
              schemaVersion: SCREEN_DOCUMENT_SCHEMA_VERSION,
              updatedById: userId ?? null,
            },
          });
        }
        await tx.screen.update({
          where: { id: screenId },
          data: {
            background: document.screen.background ?? null,
            designVersion: { increment: 1 },
          },
        });
        const previous = screen.document?.document as unknown as
          ScreenDocument | undefined;
        await this.project(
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
    await this.project(
      tx,
      projectId,
      screenId,
      undefined,
      document,
      checked.records,
    );
    return checked.issues.filter((issue) => issue.severity === 'warning');
  }

  /**
   * Writes the derived widget projection for changed nodes only. Translations
   * (keyed by widget id + property path) survive because node ids are stable;
   * when a source text changes, non-manual translations become STALE.
   */
  private async project(
    tx: Tx,
    projectId: string,
    screenId: string,
    previous: ScreenDocument | undefined,
    next: ScreenDocument,
    records: ComponentVersionRecord[],
  ) {
    const resolver = createResolver(records);
    const existingRows = await tx.widget.findMany({
      where: { screenId },
      select: { id: true, config: true },
    });
    const existing = new Map(existingRows.map((row) => [row.id, row]));
    const nodes = Object.values(next.nodes).filter(
      (node) => node.id !== next.rootId,
    );
    const nodeIds = new Set(nodes.map((node) => node.id));
    const stale = existingRows
      .filter((row) => !nodeIds.has(row.id))
      .map((row) => row.id);
    if (stale.length)
      await tx.widget.deleteMany({ where: { id: { in: stale } } });
    const changed = nodes.filter((node) => {
      if (!existing.has(node.id)) return true;
      const before = previous?.nodes[node.id];
      return !before || JSON.stringify(before) !== JSON.stringify(node);
    });
    if (!changed.length) return;
    const parents = buildParentIndex(next.nodes);
    // Projected rows reference widget_definitions(type); use the legacy type only when it exists there.
    const knownTypes = new Set(
      (
        await tx.widgetDefinition.findMany({
          where: { type: { in: [...LEGACY_NATIVE_TYPES] } },
          select: { type: true },
        })
      ).map((row) => row.type),
    );
    const defaultLanguage = await tx.projectLanguage.findFirst({
      where: { projectId, isDefault: true },
      select: { locale: true },
    });
    const tagIds = [
      ...new Set(
        changed.flatMap((node) =>
          Object.values(node.bindings ?? {}).map((binding) => binding.tagId),
        ),
      ),
    ];
    const existingTags = new Set(
      tagIds.length
        ? (
            await tx.tag.findMany({
              where: { id: { in: tagIds }, projectId },
              select: { id: true },
            })
          ).map((tag) => tag.id)
        : [],
    );
    const rowOf = (node: DocNode) => {
      const position = absolutePosition(next.nodes, node.id, parents) ?? {
        x: 0,
        y: 0,
      };
      const parentId = parents.get(node.id);
      const siblings = parentId ? (next.nodes[parentId]?.children ?? []) : [];
      const legacyType =
        typeof node.meta?.legacyType === 'string'
          ? node.meta.legacyType.toUpperCase()
          : undefined;
      const type =
        node.type === 'container'
          ? node.variant === 'popup'
            ? 'POPUP'
            : 'HMI_CONTAINER'
          : node.component?.id.startsWith('builtin:legacy.') &&
              legacyType &&
              knownTypes.has(legacyType)
            ? legacyType
            : 'HMI_COMPONENT';
      return {
        id: node.id,
        screenId,
        type,
        name: node.name.slice(0, 200) || node.id,
        parentWidgetId: null as string | null,
        x: position.x,
        y: position.y,
        width:
          node.size.width.mode === 'fixed'
            ? Math.max(1, node.size.width.value)
            : 1,
        height:
          node.size.height.mode === 'fixed'
            ? Math.max(1, node.size.height.value)
            : 1,
        rotation:
          node.placement.kind === 'free' ? (node.placement.rotation ?? 0) : 0,
        zIndex: siblings.indexOf(node.id),
        visible: node.visible !== false,
        locked: node.locked === true,
        config: this.projectedConfig(node, resolver) as Prisma.InputJsonValue,
      };
    };
    const rows = changed.map(rowOf);
    const fresh = rows.filter((row) => !existing.has(row.id));
    if (fresh.length) await tx.widget.createMany({ data: fresh });
    for (const row of rows.filter((item) => existing.has(item.id))) {
      const { id, screenId: _screenId, ...data } = row;
      await tx.widget.update({ where: { id }, data });
    }
    for (const node of changed) {
      const parentId = parents.get(node.id);
      const parentWidgetId =
        parentId && parentId !== next.rootId ? parentId : null;
      if (parentWidgetId)
        await tx.widget.update({
          where: { id: node.id },
          data: { parentWidgetId },
        });
      else if (existing.has(node.id))
        await tx.widget.update({
          where: { id: node.id },
          data: { parentWidgetId: null },
        });
    }
    const changedIds = changed.map((node) => node.id);
    await tx.widgetBinding.deleteMany({
      where: { widgetId: { in: changedIds } },
    });
    await tx.widgetAction.deleteMany({
      where: { widgetId: { in: changedIds } },
    });
    const bindings = changed.flatMap((node) =>
      Object.entries(node.bindings ?? {})
        .filter(
          ([target, binding]) =>
            existingTags.has(binding.tagId) && target.length <= 100,
        )
        .map(([target, binding]) => ({
          widgetId: node.id,
          tagId: binding.tagId,
          property: target,
          bindingType:
            binding.mode === 'write'
              ? 'WRITE'
              : binding.mode === 'readwrite'
                ? 'TWO_WAY'
                : 'READ',
          config: {
            ...(binding.transform ?? {}),
            ...(binding.expression ? { expression: binding.expression } : {}),
          } as Prisma.InputJsonValue,
        })),
    );
    if (bindings.length) await tx.widgetBinding.createMany({ data: bindings });
    const actions = changed.flatMap((node) =>
      (node.actions ?? []).map((action) => ({
        widgetId: node.id,
        event: action.event.toUpperCase().slice(0, 50),
        action: LEGACY_ACTION[action.type] ?? action.type,
        target: action.target?.slice(0, 255) ?? null,
        config: (action.config ?? {}) as Prisma.InputJsonValue,
      })),
    );
    if (actions.length) await tx.widgetAction.createMany({ data: actions });

    if (!defaultLanguage) return;
    for (const node of changed) {
      const config = this.projectedConfig(node, resolver);
      const before = existing.get(node.id)?.config as
        Record<string, unknown> | undefined;
      const properties = Object.keys(config).filter(
        (key) => LOCALIZABLE_KEYS.has(key) && typeof config[key] === 'string',
      );
      await tx.widgetTranslation.deleteMany({
        where: {
          widgetId: node.id,
          ...(properties.length ? { property: { notIn: properties } } : {}),
        },
      });
      for (const property of properties) {
        const sourceValue = config[property] as string;
        const previousSource = before
          ? getStringAtPath(before, property)
          : undefined;
        if (previousSource !== undefined && previousSource !== sourceValue) {
          await tx.widgetTranslation.updateMany({
            where: {
              widgetId: node.id,
              property,
              locale: { not: defaultLanguage.locale },
              status: { not: TranslationStatus.MANUAL },
            },
            data: { status: TranslationStatus.STALE },
          });
        }
        if (previousSource === sourceValue) continue;
        await tx.widgetTranslation.upsert({
          where: {
            widgetId_property_locale: {
              widgetId: node.id,
              property,
              locale: defaultLanguage.locale,
            },
          },
          create: {
            projectId,
            widgetId: node.id,
            property,
            locale: defaultLanguage.locale,
            value: sourceValue,
            sourceValue,
            status: TranslationStatus.SOURCE,
          },
          update: {
            value: sourceValue,
            sourceValue,
            status: TranslationStatus.SOURCE,
          },
        });
      }
    }
  }

  /** Config of the projected widget row: translatable props and code references only. */
  projectedConfig(
    node: DocNode,
    resolver: ReturnType<typeof createResolver>,
  ): Record<string, unknown> {
    const props = node.props ?? {};
    // Legacy widgets keep their full config so the legacy editor/runtime read the same data.
    if (node.component?.id.startsWith('builtin:legacy.')) return { ...props };
    const manifest = node.component
      ? resolver(node.component)?.source.manifest
      : undefined;
    const config: Record<string, unknown> = {};
    // Runtime role visibility (`access.allowedRoleIds`); containers keep it in meta.legacyConfig.
    const legacyConfig = node.meta?.legacyConfig as
      Record<string, unknown> | undefined;
    const access = props.access ?? legacyConfig?.access;
    if (access && typeof access === 'object') config.access = access;
    for (const [key, value] of Object.entries(props)) {
      const translatable = manifest
        ? (manifest.props[key]?.translatable ??
          (manifest.additionalProps === true && LOCALIZABLE_KEYS.has(key)))
        : LOCALIZABLE_KEYS.has(key);
      if (
        (translatable && typeof value === 'string') ||
        CODE_KEYS.includes(key)
      )
        config[key] = value;
    }
    return config;
  }

  /** Applies source-text changes made by localization (default-language switch or source edits) to documents. */
  async applySourceTexts(
    tx: Tx,
    changes: Array<{ widgetId: string; property: string; value: string }>,
  ) {
    if (!changes.length) return;
    const widgets = await tx.widget.findMany({
      where: {
        id: { in: [...new Set(changes.map((change) => change.widgetId))] },
      },
      select: { id: true, screenId: true },
    });
    const screenByWidget = new Map(
      widgets.map((widget) => [widget.id, widget.screenId]),
    );
    const byScreen = new Map<string, typeof changes>();
    for (const change of changes) {
      const screenId = screenByWidget.get(change.widgetId);
      if (!screenId) continue;
      byScreen.set(screenId, [...(byScreen.get(screenId) ?? []), change]);
    }
    for (const [screenId, list] of byScreen) {
      const row = await tx.screenDocumentRow.findUnique({
        where: { screenId },
      });
      if (!row) continue;
      const document = structuredClone(
        row.document as unknown as ScreenDocument,
      );
      for (const change of list) {
        const node = document.nodes[change.widgetId];
        if (!node) continue;
        if (!change.property.includes('.')) {
          node.props = {
            ...(node.props ?? {}),
            [change.property]: change.value,
          };
        } else if (getStringAtPath(node.props, change.property) !== undefined) {
          setValueAtPath(
            node.props as Record<string, unknown>,
            change.property,
            change.value,
          );
        }
      }
      document.revision = row.revision + 1;
      await tx.screenDocumentRow.update({
        where: { screenId },
        data: {
          document: document as unknown as Prisma.InputJsonValue,
          revision: row.revision + 1,
        },
      });
    }
  }
}

/**
 * Widget-row actions of a node: document actions (clicks) plus the actions
 * kept in `meta.legacyActions` (other events, RUN_SCRIPT), in chain order.
 */
export function projectedActions(node: DocNode) {
  const order = (node.meta?.actionOrder ?? {}) as Record<string, unknown>;
  const rows: Array<{
    widgetId: string;
    event: string;
    action: string;
    target: string | null;
    config: Prisma.InputJsonValue;
    sortOrder: number;
  }> = [];
  (node.actions ?? []).forEach((action, index) =>
    rows.push({
      widgetId: node.id,
      event: normalizeEventName(action.event).slice(0, 50),
      action: LEGACY_ACTION[action.type] ?? action.type,
      target: action.target?.slice(0, 255) ?? null,
      config: (action.config ?? {}) as Prisma.InputJsonValue,
      sortOrder:
        typeof order[action.id] === 'number'
          ? (order[action.id] as number)
          : index,
    }),
  );
  const kept = Array.isArray(node.meta?.legacyActions)
    ? node.meta.legacyActions
    : [];
  kept.forEach((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return;
    const legacy = item as Record<string, unknown>;
    const event = normalizeEventName(legacy.event);
    const action = normalizeActionType(legacy.action ?? legacy.type);
    if (!event || !action) return;
    rows.push({
      widgetId: node.id,
      event: event.slice(0, 50),
      action: action.slice(0, 100),
      target:
        typeof legacy.target === 'string' ? legacy.target.slice(0, 255) : null,
      config: (legacy.config && typeof legacy.config === 'object'
        ? legacy.config
        : {}) as Prisma.InputJsonValue,
      sortOrder:
        typeof legacy.sortOrder === 'number'
          ? legacy.sortOrder
          : (node.actions?.length ?? 0) + index,
    });
  });
  return rows;
}
