import { migrateRetiredEquipment } from './retired-equipment';
/**
 * Converts the previous flat widget model (absolute coordinates, global
 * zIndex, parentWidgetId) into a ScreenDocument without dropping data.
 *
 * - Ids, names, geometry, rotation, visibility and lock state are kept.
 * - Absolute coordinates become coordinates relative to the parent's content
 *   box. Absolute screens go into a Free Canvas root so the layout is kept;
 *   nothing is converted to responsive layouts by guesswork.
 * - Siblings are ordered by zIndex, then creation time: in a free canvas the
 *   order of `children` is the paint order.
 * - Every widget type maps to `builtin:legacy.<TYPE>`, which renders the same
 *   React widget as before. Unknown types map to `legacy.UNKNOWN` with their
 *   raw config kept. Anything that cannot be represented is kept in `meta`
 *   and listed in the report.
 */
import { legacyComponentRef, LEGACY_NATIVE_TYPES } from './builtins';
import { createDocument, isUuid } from './document';
import {
  migrateLegacyScript,
  normalizeEventName,
  sortActions,
} from './script-actions';
import { popupTagMapOf } from './popup-params';
import type {
  Binding,
  BindingTransform,
  CompositeComponentSource,
  DocNode,
  JsonObject,
  JsonValue,
  NodeAction,
  ScreenDocument,
} from './types';

export interface LegacyBinding {
  id?: string;
  tagId?: string;
  property?: string;
  bindingType?: string;
  config?: unknown;
  transform?: unknown;
  expression?: string | null;
}

export interface LegacyAction {
  id?: string;
  event?: string;
  action?: string;
  type?: string;
  target?: string | null;
  config?: unknown;
  sortOrder?: number;
}

export interface LegacyWidget {
  id: string;
  type: string;
  name?: string | null;
  parentWidgetId?: string | null;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rotation?: number;
  zIndex?: number;
  visible?: boolean;
  locked?: boolean;
  config?: unknown;
  bindings?: LegacyBinding[];
  actions?: LegacyAction[];
  createdAt?: string | Date;
}

export interface LegacyScreen {
  id: string;
  width: number;
  height: number;
  background?: string | null;
}

export interface ConversionWarning {
  widgetId?: string;
  code:
    | 'UNKNOWN_TYPE'
    | 'CUSTOM_CODE'
    | 'ORPHAN'
    | 'CYCLE'
    | 'NON_CONTAINER_PARENT'
    | 'BINDING_KEPT_IN_META'
    | 'ACTION_KEPT_IN_META'
    | 'PANEL_TITLE'
    | 'INVALID_GEOMETRY';
  message: string;
}

export interface ConversionReport {
  screenId: string;
  widgets: number;
  nodes: number;
  bindings: number;
  actions: number;
  customCodeWidgets: string[];
  unknownTypes: string[];
  warnings: ConversionWarning[];
}

const CONTAINER_TYPES = new Set([
  'GROUP',
  'PANEL',
  'FRAME',
  'CONTAINER',
  'POPUP',
]);
const TRANSFORM_KEYS = [
  'multiplier',
  'scale',
  'offset',
  'min',
  'max',
  'decimals',
  'invert',
  'rules',
  'defaultResult',
  'format',
  'formula',
  'formulaTags',
] as const;
const ACTION_MAP: Record<string, NodeAction['type']> = {
  NAVIGATE_SCREEN: 'navigate',
  OPEN_POPUP: 'openPopup',
  CLOSE_POPUP: 'closePopup',
  WRITE_TAG: 'writeTag',
};

function asObject(value: unknown): JsonObject {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (JSON.parse(JSON.stringify(value)) as JsonObject)
    : {};
}

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function containerStyle(config: JsonObject): Record<string, string | number> {
  const style: Record<string, string | number> = {};
  if (typeof config.background === 'string')
    style.background = config.background;
  if (typeof config.borderColor === 'string') {
    style.borderColor = config.borderColor;
    style.borderStyle = 'solid';
    style.borderWidth =
      typeof config.borderWidth === 'number' ? config.borderWidth : 1;
  }
  if (typeof config.radius === 'number') style.borderRadius = config.radius;
  if (typeof config.opacity === 'number') style.opacity = config.opacity;
  return style;
}

function convertBinding(
  binding: LegacyBinding,
): { target: string; binding: Binding } | null {
  if (!binding.property || !isUuid(binding.tagId)) return null;
  const target = binding.property.trim();
  if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,59}$/.test(target)) return null;
  const config = asObject(binding.config ?? binding.transform);
  const transform: BindingTransform = {};
  for (const key of TRANSFORM_KEYS) {
    if (config[key] !== undefined)
      (transform as Record<string, unknown>)[key] = config[key];
  }
  const expression =
    typeof binding.expression === 'string' && binding.expression
      ? binding.expression
      : typeof config.expression === 'string'
        ? config.expression
        : undefined;
  const type = (binding.bindingType ?? 'READ').toUpperCase();
  return {
    target,
    binding: {
      tagId: binding.tagId,
      mode:
        type === 'WRITE' ? 'write' : type === 'TWO_WAY' ? 'readwrite' : 'read',
      ...(Object.keys(transform).length ? { transform } : {}),
      ...(expression ? { expression } : {}),
    },
  };
}

function convertAction(
  action: LegacyAction,
  fallbackId: string,
): NodeAction | null {
  const name = (action.action ?? action.type ?? '').trim().toUpperCase();
  const type = ACTION_MAP[name];
  // Only clicks exist in the document model; other events (load, value
  // change...) stay in meta.legacyActions and run from the widget rows.
  if (normalizeEventName(action.event) !== 'CLICK') return null;
  const event = 'click';
  if (!type) return null;
  const config = asObject(action.config);
  const result: NodeAction = {
    id: action.id && isUuid(action.id) ? action.id : fallbackId,
    event,
    type,
  };
  if (action.target) result.target = action.target;
  if (type === 'writeTag') {
    const mode =
      config.mode === 'toggle' || config.mode === 'increment'
        ? config.mode
        : 'set';
    const value = config.value;
    result.config = {
      mode,
      ...(typeof value === 'number' ||
      typeof value === 'string' ||
      typeof value === 'boolean'
        ? { value }
        : {}),
    };
    if (mode === 'set' && result.config.value === undefined) return null;
  }
  if (type === 'openPopup') {
    // Parameterized popup: the tags it is opened with.
    const tagMap = popupTagMapOf(config);
    if (tagMap)
      result.config = {
        tagMap,
        ...(typeof config.tagPrefix === 'string' && config.tagPrefix
          ? { tagPrefix: config.tagPrefix }
          : {}),
      };
  }
  return result;
}

function createdTime(widget: LegacyWidget): number {
  if (!widget.createdAt) return 0;
  const time = new Date(widget.createdAt).getTime();
  return Number.isFinite(time) ? time : 0;
}

export function convertLegacyScreen(
  screen: LegacyScreen,
  widgets: readonly LegacyWidget[],
  idFactory?: () => string,
): { document: ScreenDocument; report: ConversionReport } {
  const report: ConversionReport = {
    screenId: screen.id,
    widgets: widgets.length,
    nodes: 0,
    bindings: 0,
    actions: 0,
    customCodeWidgets: [],
    unknownTypes: [],
    warnings: [],
  };
  const rootId = idFactory ? idFactory() : `root-${screen.id}`;
  const document = createDocument(
    {
      width: Math.max(
        1,
        Math.min(16384, Math.round(finite(screen.width, 1920))),
      ),
      height: Math.max(
        1,
        Math.min(16384, Math.round(finite(screen.height, 1080))),
      ),
      ...(screen.background ? { background: screen.background } : {}),
    },
    rootId,
  );
  widgets = widgets.map((widget) =>
    migrateRetiredEquipment({ ...widget, config: asObject(widget.config) }),
  );
  const byId = new Map(widgets.map((widget) => [widget.id, widget]));
  const isContainer = (widget: LegacyWidget | undefined) =>
    Boolean(widget && CONTAINER_TYPES.has(widget.type.toUpperCase()));

  // Effective parent: nearest existing container ancestor (legacy data can point at
  // missing widgets, form cycles, or nest inside non-container widgets).
  const parentOf = new Map<string, string | null>();
  for (const widget of widgets) {
    let parentId = widget.parentWidgetId ?? null;
    const seen = new Set<string>([widget.id]);
    while (parentId) {
      const parent = byId.get(parentId);
      if (!parent) {
        report.warnings.push({
          widgetId: widget.id,
          code: 'ORPHAN',
          message: `Parent ${parentId} does not exist; moved to the screen`,
        });
        parentId = null;
        break;
      }
      if (seen.has(parentId)) {
        report.warnings.push({
          widgetId: widget.id,
          code: 'CYCLE',
          message: 'Parent chain forms a cycle; moved to the screen',
        });
        parentId = null;
        break;
      }
      if (isContainer(parent)) break;
      report.warnings.push({
        widgetId: widget.id,
        code: 'NON_CONTAINER_PARENT',
        message: `Parent ${parent.type} is not a container; attached to the nearest container`,
      });
      seen.add(parentId);
      parentId = parent.parentWidgetId ?? null;
    }
    parentOf.set(widget.id, parentId);
  }

  const childrenOf = new Map<string, LegacyWidget[]>();
  for (const widget of widgets) {
    const key = parentOf.get(widget.id) ?? rootId;
    const list = childrenOf.get(key) ?? [];
    list.push(widget);
    childrenOf.set(key, list);
  }
  const indexOf = new Map(widgets.map((widget, index) => [widget.id, index]));
  for (const list of childrenOf.values()) {
    list.sort(
      (a, b) =>
        finite(a.zIndex, 0) - finite(b.zIndex, 0) ||
        createdTime(a) - createdTime(b) ||
        indexOf.get(a.id)! - indexOf.get(b.id)!,
    );
  }

  for (const widget of widgets) {
    const type = widget.type.trim().toUpperCase();
    // Legacy script keys become RUN_SCRIPT actions (kept in meta.legacyActions below).
    const scriptMigration = migrateLegacyScript<LegacyAction>({
      type,
      config: widget.config,
      actions: widget.actions,
    });
    const config = asObject(scriptMigration.config);
    const widgetActions = sortActions([
      ...(widget.actions ?? []),
      ...scriptMigration.added,
    ]);
    const parentId = parentOf.get(widget.id);
    const parent = parentId ? byId.get(parentId) : undefined;
    const width = finite(widget.width, 100);
    const height = finite(widget.height, 100);
    if (width <= 0 || height <= 0)
      report.warnings.push({
        widgetId: widget.id,
        code: 'INVALID_GEOMETRY',
        message: 'Non-positive size replaced by 1',
      });
    const rotation = finite(widget.rotation, 0) % 360;
    const meta: JsonObject = {
      legacyType: widget.type,
      legacyZ: finite(widget.zIndex, 0),
    };
    const node: DocNode = {
      id: widget.id,
      name: (widget.name ?? '').trim() || type,
      type: 'component',
      placement: {
        kind: 'free',
        x:
          Math.round(
            (finite(widget.x, 0) - (parent ? finite(parent.x, 0) : 0)) * 100,
          ) / 100,
        y:
          Math.round(
            (finite(widget.y, 0) - (parent ? finite(parent.y, 0) : 0)) * 100,
          ) / 100,
        ...(rotation ? { rotation } : {}),
      },
      size: {
        width: { mode: 'fixed', value: Math.max(1, width) },
        height: { mode: 'fixed', value: Math.max(1, height) },
      },
    };
    if (widget.visible === false && type !== 'POPUP') node.visible = false;
    if (widget.locked) node.locked = true;

    if (CONTAINER_TYPES.has(type)) {
      node.type = 'container';
      node.layout = { mode: 'free' };
      node.children = [];
      node.overflow = 'hidden';
      const style = containerStyle(config);
      if (Object.keys(style).length) node.style = style;
      if (type === 'POPUP') {
        node.variant = 'popup';
        if (parentId)
          report.warnings.push({
            widgetId: widget.id,
            code: 'NON_CONTAINER_PARENT',
            message: 'Popup moved to the screen level',
          });
      }
      if (Object.keys(config).length) meta.legacyConfig = config;
      if (type === 'PANEL' && (config.title || config.text))
        report.warnings.push({
          widgetId: widget.id,
          code: 'PANEL_TITLE',
          message:
            'Panel title kept in meta.legacyConfig; add a Text node to show it',
        });
    } else {
      node.component = legacyComponentRef(type);
      node.props = config;
      if (!(LEGACY_NATIVE_TYPES as readonly string[]).includes(type)) {
        report.unknownTypes.push(type);
        report.warnings.push({
          widgetId: widget.id,
          code: 'UNKNOWN_TYPE',
          message: `Unknown widget type ${type}; kept with its raw config`,
        });
      }
      if (type === 'HTML' || config.htmlSource || config.htmlAssetId) {
        report.customCodeWidgets.push(widget.id);
        report.warnings.push({
          widgetId: widget.id,
          code: 'CUSTOM_CODE',
          message:
            'Custom HTML code stays in the legacy sandboxed iframe; it was not converted to a template',
        });
      }
    }

    const bindings: Record<string, Binding> = {};
    const keptBindings: JsonValue[] = [];
    for (const legacy of widget.bindings ?? []) {
      const converted = convertBinding(legacy);
      if (
        !converted ||
        bindings[converted.target] ||
        (node.type === 'container' &&
          !['visible', 'disabled'].includes(converted.target))
      ) {
        keptBindings.push(asObject(legacy));
        continue;
      }
      bindings[converted.target] = converted.binding;
      report.bindings += 1;
    }
    if (Object.keys(bindings).length) node.bindings = bindings;
    // Formulas of read bindings combine extra tags (`transform.formulaTags`); the runtime reads them.
    const formulaTagIds = new Set<string>();
    for (const legacy of widget.bindings ?? []) {
      if ((legacy.bindingType ?? 'READ').toUpperCase() === 'WRITE') continue;
      const formulaTags = asObject(
        asObject(legacy.config ?? legacy.transform).formulaTags,
      );
      for (const tagId of Object.values(formulaTags))
        if (isUuid(tagId)) formulaTagIds.add(tagId);
    }
    if (formulaTagIds.size) meta.formulaTagIds = [...formulaTagIds];
    if (keptBindings.length) {
      meta.legacyBindings = keptBindings;
      report.warnings.push({
        widgetId: widget.id,
        code: 'BINDING_KEPT_IN_META',
        message: `${keptBindings.length} binding(s) could not be mapped and were kept in meta.legacyBindings`,
      });
    }

    const actions: NodeAction[] = [];
    const keptActions: JsonValue[] = [];
    // Position of each converted action in its event chain, so a projection
    // back to widget rows restores the order with the kept (meta) actions.
    const actionOrder: JsonObject = {};
    widgetActions.forEach((legacy, index) => {
      const converted = convertAction(
        legacy,
        `${widget.id.slice(0, 24)}-a${index}`,
      );
      if (
        !converted ||
        (node.type === 'container' && converted.event !== 'click')
      )
        keptActions.push(asObject(legacy));
      else {
        actions.push(converted);
        actionOrder[converted.id] =
          typeof legacy.sortOrder === 'number' ? legacy.sortOrder : index;
      }
    });
    if (actions.length) {
      node.actions = actions;
      report.actions += actions.length;
      if (keptActions.length) meta.actionOrder = actionOrder;
    }
    if (keptActions.length) {
      meta.legacyActions = keptActions;
      report.warnings.push({
        widgetId: widget.id,
        code: 'ACTION_KEPT_IN_META',
        message: `${keptActions.length} action(s) could not be mapped and were kept in meta.legacyActions`,
      });
    }
    node.meta = meta;
    document.nodes[node.id] = node;
  }

  // Popups always live at the screen level.
  for (const widget of widgets) {
    if (widget.type.toUpperCase() === 'POPUP' && parentOf.get(widget.id)) {
      const parentKey = parentOf.get(widget.id)!;
      childrenOf.set(
        parentKey,
        (childrenOf.get(parentKey) ?? []).filter(
          (item) => item.id !== widget.id,
        ),
      );
      const popupNode = document.nodes[widget.id];
      const parent = byId.get(parentKey);
      if (popupNode.placement.kind === 'free' && parent) {
        popupNode.placement = {
          ...popupNode.placement,
          x: finite(widget.x, 0),
          y: finite(widget.y, 0),
        };
      }
      childrenOf.set(rootId, [...(childrenOf.get(rootId) ?? []), widget]);
    }
  }
  for (const [parentKey, list] of childrenOf) {
    const parent = document.nodes[parentKey];
    if (parent) parent.children = list.map((widget) => widget.id);
  }
  report.nodes = Object.keys(document.nodes).length;
  report.unknownTypes = [...new Set(report.unknownTypes)];
  return { document, report };
}

export interface LegacySymbolDefinition {
  width: number;
  height: number;
  widgets: Array<Omit<LegacyWidget, 'createdAt'>>;
}

/** Converts a project symbol (copy-on-insert group) into a composite source without public props. */
export function convertLegacySymbol(
  definition: LegacySymbolDefinition,
  name: string,
): CompositeComponentSource {
  const { document } = convertLegacyScreen(
    {
      id: 'symbol',
      width: Math.max(1, Math.round(definition.width)),
      height: Math.max(1, Math.round(definition.height)),
    },
    definition.widgets,
    () => 'root',
  );
  const nodes: Record<string, DocNode> = {};
  for (const node of Object.values(document.nodes)) {
    const copy = structuredClone(node);
    // Composite sources cannot bind tags or define actions; keep them for reference.
    if (copy.bindings || copy.actions) {
      copy.meta = {
        ...(copy.meta ?? {}),
        symbolBindings: (copy.bindings ?? {}) as unknown as JsonValue,
        symbolActions: (copy.actions ?? []) as unknown as JsonValue,
      };
      delete copy.bindings;
      delete copy.actions;
    }
    nodes[copy.id] = copy;
  }
  nodes.root = {
    ...nodes.root,
    name,
    size: { width: { mode: 'fill' }, height: { mode: 'fill' } },
  };
  return {
    kind: 'composite',
    manifest: {
      props: {},
      events: [{ name: 'click' }],
      size: {
        width: Math.max(1, definition.width),
        height: Math.max(1, definition.height),
        resizable: true,
      },
    },
    exposes: {},
    rootId: 'root',
    nodes,
  };
}
