/** Projection of screen documents into widget rows, and source texts written back (DocumentsService). */
import { projectedBindings } from './document-bindings';
import { Prisma, TranslationStatus } from '@prisma/client';
import {
  DocNode,
  isUuid,
  normalizeEventName,
  normalizeActionType,
  withoutRetiredActions,
  ScreenDocument,
  ComponentVersionRecord,
  createResolver,
  buildParentIndex,
  LEGACY_NATIVE_TYPES,
  absolutePosition,
} from '../../hmi-core';
import {
  getStringAtPath,
  setValueAtPath,
} from '../../common/localization/widget-localization';

type Tx = Prisma.TransactionClient;

export const CODE_KEYS = [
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
  ackAlarms: 'ACK_ALARMS',
  notify: 'NOTIFY',
  setLanguage: 'SET_LANGUAGE',
};

/**
 * Widget-row actions of a node: document actions (clicks) plus the actions
 * kept in `meta.legacyActions` (other events, RUN_SCRIPT), in chain order.
 */
export function projectedActions(node: DocNode) {
  const order = (node.meta?.actionOrder ?? {}) as Record<string, unknown>;
  const rows: Array<{
    id?: string;
    widgetId: string;
    event: string;
    action: string;
    target: string | null;
    config: Prisma.InputJsonValue;
    sortOrder: number;
  }> = [];
  withoutRetiredActions(node.actions ?? []).forEach((action, index) =>
    rows.push({
      ...(node.meta?.legacyType && isUuid(action.id) ? { id: action.id } : {}),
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
  const kept = withoutRetiredActions(
    Array.isArray(node.meta?.legacyActions)
      ? (node.meta.legacyActions as Array<{ action?: unknown; type?: unknown }>)
      : [],
  );
  kept.forEach((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return;
    const legacy = item as Record<string, unknown>;
    const event = normalizeEventName(legacy.event);
    const action = normalizeActionType(legacy.action ?? legacy.type);
    if (!event || !action) return;
    rows.push({
      ...(isUuid(legacy.id) ? { id: legacy.id as string } : {}),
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

/**
 * Updates the derived widget projection in place. Ancestor layout changes
 * also affect descendant geometry. Translations
 * (keyed by widget id + property path) survive because node ids are stable;
 * when a source text changes, non-manual translations become STALE.
 */
export async function projectDocument(
  tx: Tx,
  projectId: string,
  screenId: string,
  previous: ScreenDocument | undefined,
  next: ScreenDocument,
  records: ComponentVersionRecord[],
  options: { syncTranslations?: boolean } = {},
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
  const parents = buildParentIndex(next.nodes);
  const previousParents = previous
    ? buildParentIndex(previous.nodes)
    : undefined;
  const changed = nodes.filter((node) => {
    if (!existing.has(node.id) || !previous?.nodes[node.id]) return true;
    if (JSON.stringify(previous.nodes[node.id]) !== JSON.stringify(node))
      return true;
    // Moving a parent or reordering siblings changes rows even when this node is unchanged.
    if (parents.get(node.id) !== previousParents?.get(node.id)) return true;
    if (
      JSON.stringify(
        absolutePosition(previous.nodes, node.id, previousParents),
      ) !== JSON.stringify(absolutePosition(next.nodes, node.id, parents))
    )
      return true;
    const parentId = parents.get(node.id);
    return (
      parentId &&
      previous.nodes[parentId]?.children?.indexOf(node.id) !==
        next.nodes[parentId]?.children?.indexOf(node.id)
    );
  });
  if (!changed.length) return;
  // Projected rows reference widget_definitions(type); use the legacy type only when it exists there.
  const knownTypes = new Set(
    (
      await tx.widgetDefinition.findMany({
        where: {
          type: {
            in: [
              ...LEGACY_NATIVE_TYPES,
              'PANEL',
              'GROUP',
              'POPUP',
              'FRAME',
              'CONTAINER',
            ],
          },
        },
        select: { type: true },
      })
    ).map((row) => row.type),
  );
  const defaultLanguage =
    options.syncTranslations === false
      ? null
      : await tx.projectLanguage.findFirst({
          where: { projectId, isDefault: true },
          select: { locale: true },
        });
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
    const nativeLegacy =
      (node.type === 'container' ||
        node.component?.id.startsWith('builtin:legacy.')) &&
      legacyType &&
      knownTypes.has(legacyType);
    const type = nativeLegacy
      ? legacyType
      : node.type === 'container'
        ? node.variant === 'popup'
          ? 'POPUP'
          : 'HMI_CONTAINER'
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
      zIndex:
        typeof node.meta?.legacyZ === 'number'
          ? node.meta.legacyZ
          : siblings.indexOf(node.id),
      visible: node.variant === 'popup' ? false : node.visible !== false,
      locked: node.locked === true,
      config: projectedWidgetConfig(node, resolver) as Prisma.InputJsonValue,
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
  const projected = changed.flatMap(projectedBindings);
  const tagIds = [...new Set(projected.map((binding) => binding.tagId))];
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
  const bindings = projected.filter(
    (binding) =>
      existingTags.has(binding.tagId) && binding.property.length <= 100,
  );
  if (bindings.length) await tx.widgetBinding.createMany({ data: bindings });
  const actions = changed.flatMap(projectedActions);
  if (actions.length) await tx.widgetAction.createMany({ data: actions });

  if (!defaultLanguage) return;
  for (const node of changed) {
    const config = projectedWidgetConfig(node, resolver);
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
export function projectedWidgetConfig(
  node: DocNode,
  resolver: ReturnType<typeof createResolver>,
): Record<string, unknown> {
  const props = node.props ?? {};
  if (node.type === 'container' && typeof node.meta?.legacyType === 'string')
    return { ...((node.meta.legacyConfig ?? {}) as Record<string, unknown>) };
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
    if ((translatable && typeof value === 'string') || CODE_KEYS.includes(key))
      config[key] = value;
  }
  return config;
}

/** Applies source-text changes made by localization (default-language switch or source edits) to documents. */
export async function applyDocumentSourceTexts(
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
    const document = structuredClone(row.document as unknown as ScreenDocument);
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
