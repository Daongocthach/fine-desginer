/**
 * ScreenDocument model shared by designer-web and designer-server.
 *
 * This module is pure TypeScript: no Node, DOM or framework imports, so the
 * same validation runs in the browser (instant feedback) and on the server
 * (trust boundary). See docs/hmi-architecture.md.
 */

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue =
  JsonPrimitive | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

export const SCREEN_DOCUMENT_SCHEMA_VERSION = 1 as const;

export type NodeId = string;

/** Sizing of one axis. `fill` takes the remaining space, `hug` fits the content. */
export type SizeSpec =
  { mode: 'fixed'; value: number } | { mode: 'fill' } | { mode: 'hug' };

export interface NodeSize {
  width: SizeSpec;
  height: SizeSpec;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
}

export type FlexAlign = 'start' | 'center' | 'end' | 'stretch';
export type FlexJustify =
  'start' | 'center' | 'end' | 'between' | 'around' | 'evenly';

export interface FreeLayout {
  mode: 'free';
  padding?: number;
}

export interface FlexLayout {
  mode: 'flex';
  direction: 'row' | 'column';
  gap?: number;
  padding?: number;
  align?: FlexAlign;
  justify?: FlexJustify;
  wrap?: boolean;
}

export interface GridLayout {
  mode: 'grid';
  /** Track sizes, e.g. ['1fr', '1fr', '240px']. */
  columns: string[];
  rows: string[];
  gap?: number;
  padding?: number;
}

export type ContainerLayout = FreeLayout | FlexLayout | GridLayout;
export type LayoutMode = ContainerLayout['mode'];

/** Position of a node inside a free canvas, relative to the parent's content box (px). */
export interface FreePlacement {
  kind: 'free';
  x: number;
  y: number;
  rotation?: number;
  /** Optional local stacking override inside the parent's stacking context. */
  z?: number;
}

export interface FlexPlacement {
  kind: 'flex';
  grow?: number;
  alignSelf?: FlexAlign;
  z?: number;
}

export interface GridPlacement {
  kind: 'grid';
  /** 1-based grid line indices. */
  column: number;
  row: number;
  columnSpan: number;
  rowSpan: number;
  z?: number;
}

export type Placement = FreePlacement | FlexPlacement | GridPlacement;

export type BindingMode = 'read' | 'write' | 'readwrite';

/** Legacy-compatible transform (scale/offset/clamp/decimals/invert/rules/format). */
export interface BindingTransform {
  multiplier?: number;
  scale?: number;
  offset?: number;
  min?: number;
  max?: number;
  decimals?: number;
  invert?: boolean;
  rules?: Array<{
    op: '==' | '!=' | '>' | '>=' | '<' | '<=';
    value: JsonPrimitive;
    result: JsonPrimitive;
  }>;
  defaultResult?: JsonPrimitive;
  format?: string;
  /** Legacy editor formula combining the bound tag (`value`) with `formulaTags` (runs before the rest). */
  formula?: string;
  /** Variable name → tag id of the formula's extra tags. */
  formulaTags?: Record<string, string>;
}

export interface Binding {
  tagId: string;
  mode: BindingMode;
  transform?: BindingTransform;
  /** Restricted expression evaluated after `transform`; variables `value`, `quality`, `props`. */
  expression?: string;
}

export type ActionType =
  | 'navigate'
  | 'openPopup'
  | 'closePopup'
  | 'writeTag'
  | 'ackAlarms'
  | 'notify'
  | 'setLanguage'
  | 'focus3d';
export type WriteMode =
  | 'set'
  | 'toggle'
  | 'increment'
  | 'bit-set'
  | 'bit-clear'
  | 'bit-toggle';

export interface NodeAction {
  id: string;
  /** Event declared by the component manifest (e.g. `click`, `change`). */
  event: string;
  type: ActionType;
  /** Screen id (navigate/openPopup), tag id (writeTag), MODEL_3D widget id (focus3d). */
  target?: string;
  config?: {
    mode?: WriteMode;
    value?: JsonPrimitive;
    /** writeTag `bit-*` modes: bit 0..31 of the current integer value. */
    bit?: number;
    confirm?: boolean;
    /** ackAlarms: alarms to acknowledge (absent: every unacknowledged alarm). */
    alarmIds?: string[];
    /** notify: toast text and tone. */
    message?: string;
    tone?: 'info' | 'success' | 'warning' | 'error';
    /** setLanguage: a project language locale. */
    locale?: string;
    /** openPopup: tags passed to a parameterized popup (popup tag id → shown tag id). */
    tagMap?: Record<string, string>;
    tagPrefix?: string;
    /** focus3d: part key/name (or view: 'home'), optional distance multiplier and duration (ms). */
    partKey?: string;
    view?: 'home';
    distance?: number;
    duration?: number;
  };
}

export interface ComponentRef {
  id: string;
  version: number;
}

export type Breakpoint = 'md' | 'sm';

export interface ResponsiveOverride {
  layout?: ContainerLayout;
  size?: Partial<NodeSize>;
  placement?: Placement;
  visible?: boolean;
}

export type ContainerVariant = 'frame';

export interface DocNode {
  id: NodeId;
  name: string;
  type: 'container' | 'component';
  /** Canonical hierarchy: ordered child ids. Parents are derived, never stored. */
  children?: NodeId[];
  /** Container only. */
  layout?: ContainerLayout;
  /** Container only. */
  variant?: ContainerVariant;
  /** Component only. */
  component?: ComponentRef;
  placement: Placement;
  size: NodeSize;
  props?: JsonObject;
  /** Containers: visual style keys; components: declared style properties (CSS variables). */
  style?: Record<string, string | number>;
  /** Keyed by target: a bindable prop name, `visible`, `disabled` or `style.<key>`. */
  bindings?: Record<string, Binding>;
  actions?: NodeAction[];
  visible?: boolean;
  locked?: boolean;
  overflow?: 'visible' | 'hidden' | 'auto';
  /** Slot of the parent component this node is rendered in. */
  slot?: string;
  responsive?: Partial<Record<Breakpoint, ResponsiveOverride>>;
  meta?: JsonObject;
}

export interface ScreenTheme {
  fontFamily?: string;
  textColor?: string;
  accentColor?: string;
}

export interface ScreenMeta {
  width: number;
  height: number;
  background?: string;
  theme?: ScreenTheme;
}

export interface ScreenDocument {
  schemaVersion: typeof SCREEN_DOCUMENT_SCHEMA_VERSION;
  revision: number;
  screen: ScreenMeta;
  rootId: NodeId;
  nodes: Record<NodeId, DocNode>;
}

/* ------------------------------------------------------------------------- */
/* Component definitions                                                      */
/* ------------------------------------------------------------------------- */

export type ComponentKind = 'template' | 'composite' | 'native';
export type ComponentVersionStatus = 'DRAFT' | 'PUBLISHED';

export type PropType =
  'string' | 'number' | 'boolean' | 'color' | 'enum' | 'json';

export interface PropSpec {
  type: PropType;
  default?: JsonValue;
  label?: string;
  description?: string;
  bindable?: boolean;
  translatable?: boolean;
  options?: string[];
  min?: number;
  max?: number;
  unit?: string;
  group?: 'content' | 'data' | 'style' | 'behavior';
}

export type StylePropType = 'color' | 'length' | 'number' | 'string';

export interface StylePropSpec {
  type: StylePropType;
  default?: string | number;
  label?: string;
}

export interface EventSpec {
  name: string;
  label?: string;
  /** Type of the value emitted with the event (e.g. `change` of an input). */
  valueType?: 'number' | 'string' | 'boolean';
  /** The emitted value is written through a `write`/`readwrite` binding of this prop. */
  writesProp?: string;
}

export interface ComponentManifest {
  props: Record<string, PropSpec>;
  /** Accept props that are not declared (legacy native widgets keep their raw config). */
  additionalProps?: boolean;
  styleProps?: Record<string, StylePropSpec>;
  events?: EventSpec[];
  slots?: string[];
  size: {
    width: number;
    height: number;
    minWidth?: number;
    minHeight?: number;
    maxWidth?: number;
    maxHeight?: number;
    resizable?: boolean;
  };
  /** Asset ids (asset:<uuid>) the component uses. */
  assets?: string[];
  /** Named sample prop values used to check and preview states. */
  sampleStates?: Record<string, JsonObject>;
  ai?: { keywords?: string[]; description?: string; usage?: string };
}

export interface TemplateComponentSource {
  kind: 'template';
  manifest: ComponentManifest;
  template: string;
  css: string;
}

export interface CompositeExposedProp {
  /** Local node id inside the composite subtree. */
  node: NodeId;
  prop: string;
}

export interface CompositeComponentSource {
  kind: 'composite';
  manifest: ComponentManifest;
  /** Public prop -> internal prop targets. */
  exposes: Record<string, CompositeExposedProp[]>;
  rootId: NodeId;
  nodes: Record<NodeId, DocNode>;
}

export interface NativeComponentSource {
  kind: 'native';
  manifest: ComponentManifest;
  nativeType: string;
}

export type ComponentSource =
  TemplateComponentSource | CompositeComponentSource | NativeComponentSource;

/** A resolved, immutable (published) or draft version of a definition. */
export interface ComponentVersionRecord {
  definitionId: string;
  version: number;
  status: ComponentVersionStatus;
  key: string;
  name: string;
  category: string;
  description?: string;
  source: ComponentSource;
}

export function componentKey(ref: ComponentRef): string {
  return `${ref.id}@${ref.version}`;
}

/** Resolves component versions; must return undefined for unknown refs. */
export type ComponentResolver = (
  ref: ComponentRef,
) => ComponentVersionRecord | undefined;

export interface Issue {
  path: string;
  message: string;
  severity: 'error' | 'warning';
}
