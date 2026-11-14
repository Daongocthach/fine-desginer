import { createHash } from 'node:crypto';
import { createDocument, isUuid } from '../../hmi-core/document';
import type { DocNode, ScreenDocument } from '../../hmi-core/types';

export interface PopupMigrationScreen {
  id: string;
  document: ScreenDocument;
}

export interface ExtractedPopup {
  sourceScreenId: string;
  sourceNodeId: string;
  id: string;
  name: string;
  width: number;
  height: number;
  config: Record<string, unknown>;
  document: ScreenDocument;
  movedNodeIds: string[];
  nodeIds: Map<string, string>;
}

/** Stable identities make dry-run output reproducible and retries safe. */
export function popupMigrationId(key: string): string {
  const hex = createHash('sha256').update(`popup-screen:${key}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function remapNodeIds<T>(value: T, ids: ReadonlyMap<string, string>): T {
  if (typeof value === 'string') return (ids.get(value) ?? value) as T;
  if (value instanceof Date) return value;
  if (Array.isArray(value)) return value.map((item: unknown) => remapNodeIds(item, ids)) as T;
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) =>
    [ids.get(key) ?? key, remapNodeIds(item, ids)])) as T;
}

/** Remap only action targets, including legacy actions and screen event handlers. */
export function remapPopupActionTargets<T>(value: T, targets: ReadonlyMap<string, string>): T {
  if (Array.isArray(value))
    return value.map((item: unknown) => remapPopupActionTargets(item, targets)) as T;
  if (!value || typeof value !== 'object') return value;
  const row = value as Record<string, unknown>;
  const result = Object.fromEntries(
    Object.entries(row).map(([key, item]) => [key, remapPopupActionTargets(item, targets)]),
  );
  if (['OPEN_POPUP', 'openPopup'].includes(String(row.action ?? row.type)) &&
      typeof row.target === 'string' && targets.has(row.target))
    result.target = targets.get(row.target);
  return result as T;
}

/** Screen handlers stay on the source unless they explicitly name a widget owner. */
export function migratePopupEventHandler<T extends { screenId: string | null; config: unknown }>(
  handler: T, popups: readonly ExtractedPopup[], targets: ReadonlyMap<string, string>,
): T {
  const owner = object(handler.config).widgetId;
  const attachedPopup = typeof owner === 'string'
    ? popups.find((popup) => popup.sourceScreenId === handler.screenId && popup.nodeIds.has(owner))
    : undefined;
  const ids = new Map(popups.flatMap((popup) => [...popup.nodeIds]));
  const next = remapNodeIds(remapPopupActionTargets(handler, targets), ids);
  return attachedPopup ? { ...next, screenId: attachedPopup.id } : next;
}

/** Pure transformation: the database widget projection is deliberately not an input. */
export function extractPopupScreens(screens: readonly PopupMigrationScreen[]) {
  const popups: ExtractedPopup[] = [];
  const targets = new Map<string, string>();
  const sources = screens.map((screen) => ({ ...screen, document: structuredClone(screen.document) }));
  for (const source of sources) {
    const original = source.document;
    const popupIds = new Set(Object.values(original.nodes)
      .filter((node) => node.type === 'container' &&
        ((node as unknown as { variant?: string }).variant === 'popup' || node.meta?.legacyType === 'POPUP'))
      .map((node) => node.id));
    if (popupIds.has(original.rootId)) throw new Error(`Popup cannot be the document root: ${source.id}`);
    const moved = new Set<string>();
    for (const popupId of popupIds) {
      const popup = original.nodes[popupId];
      const id = popupMigrationId(`${source.id}:${popupId}`);
      targets.set(popupId, id);
      const rawWidth = popup.size.width.mode === 'fixed' ? popup.size.width.value : 0;
      const rawHeight = popup.size.height.mode === 'fixed' ? popup.size.height.value : 0;
      if (!Number.isFinite(rawWidth) || !Number.isFinite(rawHeight) || rawWidth <= 0 || rawHeight <= 0)
        throw new Error(`Popup ${popupId} must have positive fixed dimensions`);
      // Screen dimensions are integers, unlike the legacy widget's Float columns.
      const width = Math.max(1, Math.round(rawWidth));
      const height = Math.max(1, Math.round(rawHeight));
      const config = object(popup.meta?.legacyConfig);
      const popupConfig = {
        ...(typeof config.title === 'string' ? { title: config.title } : {}),
        closeOnBackdrop: typeof config.closeOnBackdrop === 'boolean' ? config.closeOnBackdrop : true,
        ...(typeof config.backdropColor === 'string' ? { backdropColor: config.backdropColor } : {}),
        position: popup.placement.kind === 'free'
          ? { x: popup.placement.x, y: popup.placement.y }
          : 'center',
      };
      const document = createDocument({ width, height, background: 'transparent' }, `root-${id}`);
      const subtree = new Set<string>();
      const collect = (nodeId: string) => {
        if (subtree.has(nodeId)) throw new Error(`Cycle in popup ${popupId}`);
        const node = original.nodes[nodeId];
        if (!node) throw new Error(`Missing popup child ${nodeId}`);
        subtree.add(nodeId);
        for (const child of node.children ?? []) if (!popupIds.has(child)) collect(child);
      };
      collect(popupId);
      const nodeIds = new Map([...subtree].map((nodeId) => [nodeId,
        isUuid(nodeId) ? nodeId : popupMigrationId(`${source.id}:node:${nodeId}`)]));
      for (const nodeId of subtree) {
        const node: DocNode = structuredClone(original.nodes[nodeId]);
        node.id = nodeIds.get(nodeId)!;
        if (node.children) node.children = node.children.filter((child) => subtree.has(child)).map((child) => nodeIds.get(child)!);
        if (nodeId === popupId) {
          delete node.variant;
          node.placement = { kind: 'free', x: 0, y: 0 };
          node.visible = true;
          node.meta = { ...node.meta, legacyType: 'PANEL' };
          const legacyConfig = { ...object(node.meta.legacyConfig) };
          for (const key of ['title', 'closeOnBackdrop', 'backdropColor']) delete legacyConfig[key];
          node.meta.legacyConfig = legacyConfig as NonNullable<DocNode['meta']>;
        }
        document.nodes[node.id] = node;
        moved.add(nodeId);
      }
      document.nodes[document.rootId].children = [nodeIds.get(popupId)!];
      popups.push({ sourceScreenId: source.id, sourceNodeId: popupId, id, name: popup.name,
        width, height, config: { popup: popupConfig }, document,
        movedNodeIds: [...subtree], nodeIds });
    }
    for (const nodeId of moved) delete original.nodes[nodeId];
    for (const node of Object.values(original.nodes))
      if (node.children) node.children = node.children.filter((child) => !moved.has(child));
  }
  const nodeIds = new Map(popups.flatMap((popup) => [...popup.nodeIds]));
  return {
    targets,
    sources: sources.map((source) => ({ ...source,
      document: remapNodeIds(remapPopupActionTargets(source.document, targets), nodeIds) })),
    popups: popups.map((popup) => ({ ...popup,
      document: remapNodeIds(remapPopupActionTargets(popup.document, targets), nodeIds) })),
  };
}
