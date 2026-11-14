/**
 * Built-in component catalog shipped with the application.
 *
 * Built-ins are immutable per version: a change to a built-in (templates in
 * builtin-templates-*.ts, composites in builtin-composites.ts) must be
 * released as a new entry with `version + 1`, so published screens keep the
 * version they reference. Ids use the `builtin:` prefix and never collide with
 * project definitions (UUIDs).
 */
import type {
  ComponentManifest,
  ComponentRef,
  ComponentResolver,
  ComponentSource,
  ComponentVersionRecord,
} from './types';
import {
  TEXT_BUILTIN,
  IMAGE_BUILTIN,
  ICON_BUILTIN,
} from './builtin-templates-basic';
import {
  METRIC_BUILTIN,
  INDICATOR_BUILTIN,
  GAUGE_BUILTIN,
  TREND_BUILTIN,
  TABLE_BUILTIN,
} from './builtin-templates-display';
import {
  PUMP_BUILTIN,
  VALVE_BUILTIN,
  TANK_BUILTIN,
  PIPE_BUILTIN,
} from './builtin-templates-process';
import {
  BUTTON_BUILTIN,
  TOGGLE_BUILTIN,
  NUMERIC_INPUT_BUILTIN,
} from './builtin-templates-controls';
import { COMPOSITE_BUILTINS } from './builtin-composites';

const TEMPLATE_BUILTINS: ComponentVersionRecord[] = [
  TEXT_BUILTIN,
  METRIC_BUILTIN,
  INDICATOR_BUILTIN,
  PUMP_BUILTIN,
  VALVE_BUILTIN,
  TANK_BUILTIN,
  PIPE_BUILTIN,
  GAUGE_BUILTIN,
  BUTTON_BUILTIN,
  TOGGLE_BUILTIN,
  IMAGE_BUILTIN,
  TREND_BUILTIN,
  TABLE_BUILTIN,
  NUMERIC_INPUT_BUILTIN,
  ICON_BUILTIN,
];

/* Legacy native widgets: the React widgets of the previous editor, used by converted screens. */
export const LEGACY_NATIVE_TYPES = [
  'HTML',
  'TEXT',
  'BUTTON',
  'PUSH_BUTTON',
  'IMAGE',
  'RECTANGLE',
  'ELLIPSE',
  'TRIANGLE',
  'LINE',
  'CHART',
  'LANGUAGE_SELECTOR',
  'SCREEN_CONTAINER',
  'NAV_MENU',
  'VIDEO',
  'REPEATER',
  'NUMERIC_VALUE',
  'ICON',
  'PROGRESS_BAR',
  'DATETIME',
  'INPUT',
  'SELECT',
  'RADIO',
  'CHECKBOX',
  'ROCKER_BUTTON',
  'SWITCH',
  'TOGGLE_BUTTON',
  'SLIDER',
  'NAVIGATION_BUTTON',
  'POPUP_BUTTON',
  'ALARM_LIST',
  'ALARM_INFO',
  'TAG_TABLE',
  'DATA_TABLE',
  'HTTP_TABLE',
  'REALTIME_TREND',
  'AREA_CHART',
  'PIE_CHART',
  'DONUT_CHART',
  'SCATTER_CHART',
  'MODEL_3D',
  'UNKNOWN',
] as const;

const LEGACY_INPUT_TYPES = new Set([
  'INPUT',
  'SELECT',
  'RADIO',
  'CHECKBOX',
  'SWITCH',
  'TOGGLE_BUTTON',
  'SLIDER',
  'ROCKER_BUTTON',
]);

const LEGACY_BINDABLE = [
  'value',
  'text',
  'state',
  'color',
  'active',
  'src',
  'opacity',
  'series',
  'label',
  'level',
  'items',
];

function legacyRecord(type: string): ComponentVersionRecord {
  const manifest: ComponentManifest = {
    props: Object.fromEntries(
      LEGACY_BINDABLE.map((name) => [
        name,
        { type: 'json' as const, bindable: true },
      ]),
    ),
    additionalProps: true,
    events: LEGACY_INPUT_TYPES.has(type)
      ? [{ name: 'click' }, { name: 'change', writesProp: 'value' }]
      : [{ name: 'click' }],
    size: {
      width: 160,
      height: 80,
      minWidth: 1,
      minHeight: 1,
      resizable: true,
    },
    ai: {
      keywords: [type.toLowerCase()],
      description: `Legacy ${type} widget kept from converted screens. Prefer the new built-in components for new designs.`,
    },
  };
  return {
    definitionId: `builtin:legacy.${type}`,
    version: 1,
    status: 'PUBLISHED',
    key: `legacy.${type.toLowerCase()}`,
    name: `${type} (legacy)`,
    category: 'legacy',
    description: `Previous-editor ${type} widget.`,
    source: { kind: 'native', manifest, nativeType: type },
  };
}

export const BUILTIN_COMPONENTS: readonly ComponentVersionRecord[] = [
  ...TEMPLATE_BUILTINS,
  ...COMPOSITE_BUILTINS,
  ...LEGACY_NATIVE_TYPES.map(legacyRecord),
];

const BUILTIN_BY_KEY = new Map(
  BUILTIN_COMPONENTS.map((record) => [
    `${record.definitionId}@${record.version}`,
    record,
  ]),
);

export function isBuiltinId(id: string): boolean {
  return id.startsWith('builtin:');
}

export function builtinComponent(
  ref: ComponentRef,
): ComponentVersionRecord | undefined {
  return BUILTIN_BY_KEY.get(`${ref.id}@${ref.version}`);
}

export function legacyComponentRef(type: string): ComponentRef {
  const upper = type.trim().toUpperCase();
  const known = (LEGACY_NATIVE_TYPES as readonly string[]).includes(upper);
  return { id: `builtin:legacy.${known ? upper : 'UNKNOWN'}`, version: 1 };
}

/** Resolver over built-ins plus additional (project) records. */
export function createResolver(
  records: Iterable<ComponentVersionRecord> = [],
): ComponentResolver & { records: Map<string, ComponentVersionRecord> } {
  const map = new Map<string, ComponentVersionRecord>();
  for (const record of records)
    map.set(`${record.definitionId}@${record.version}`, record);
  const resolver = ((ref: ComponentRef) =>
    builtinComponent(ref) ??
    map.get(`${ref.id}@${ref.version}`)) as ComponentResolver & {
    records: Map<string, ComponentVersionRecord>;
  };
  resolver.records = map;
  return resolver;
}

export function builtinSource(id: string): ComponentSource | undefined {
  return builtinComponent({ id, version: 1 })?.source;
}
