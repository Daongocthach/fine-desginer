/**
 * One-way conversion of retired widget types: the equipment widgets (now
 * icons) and the basic widgets folded into other types. No renderer or
 * catalog entry remains for any of them.
 */
export const RETIRED_EQUIPMENT_TYPES = [
  'TANK',
  'MOTOR',
  'PUMP',
  'VALVE',
  'PIPE',
  'CONVEYOR',
  'FAN',
  'SENSOR',
  'HEATER',
  'CIRCUIT_BREAKER',
] as const;
/** Basic widgets folded into a kept type, with the config the new type needs. */
const BASIC_TARGETS: Record<
  string,
  {
    type: string;
    config: (original: Record<string, unknown>) => Record<string, unknown>;
  }
> = {
  OPC_UA_DASHBOARD: {
    type: 'TAG_TABLE',
    config: () => ({
      rowSource: 'tags',
      tagColumns: ['name', 'value', 'quality', 'updatedAt'],
      pageSize: 20,
    }),
  },
  IMAGE_CHANGER: { type: 'IMAGE', config: () => ({}) },
  TEXT_INPUT: { type: 'INPUT', config: () => ({ inputType: 'text' }) },
  NUMERIC_INPUT: { type: 'INPUT', config: () => ({ inputType: 'number' }) },
  RADIO_GROUP: { type: 'SELECT', config: () => ({}) },
  CHECKBOX_GROUP: { type: 'NUMERIC_VALUE', config: () => ({ format: 'text' }) },
  LED: { type: 'ICON', config: statusDot },
  INDICATOR: { type: 'ICON', config: statusDot },
  GAUGE: {
    type: 'ICON',
    config: (original) => ({
      iconSet: 'gauge',
      gaugeLabel: typeof original.label === 'string' ? original.label : '',
    }),
  },
  LINEAR_GAUGE: {
    type: 'PROGRESS_BAR',
    config: (original) => ({
      unit: typeof original.unit === 'string' ? original.unit : '',
      showValue: true,
    }),
  },
  DURATION_DISPLAY: {
    type: 'NUMERIC_VALUE',
    config: () => ({ format: 'duration' }),
  },
  QUALITY_DISPLAY: {
    type: 'NUMERIC_VALUE',
    config: () => ({ format: 'number' }),
  },
};

/** LED and status indicator as an icon dot with the same on/off/no-data colors. */
function statusDot(original: Record<string, unknown>) {
  return {
    iconSet: 'lucide',
    icon: 'circle-dot',
    iconStatusEnabled: true,
    iconStatusProperty: 'value',
    iconShowStatus:
      original.showStateText === true || original.strictData === true,
    runningColor: original.colorOn ?? '#22c55e',
    stoppedColor: original.colorOff ?? '#475569',
    noDataColor: original.colorNoData ?? '#94a3b8',
  };
}

export const RETIRED_BASIC_TYPES = Object.keys(BASIC_TARGETS);

/** Every retired type: hidden from the catalog and converted when read. */
export const RETIRED_WIDGET_TYPES: readonly string[] = [
  ...RETIRED_EQUIPMENT_TYPES,
  ...RETIRED_BASIC_TYPES,
];

/** Type a retired widget becomes. */
export function retiredTargetType(type: string): string {
  return BASIC_TARGETS[type.trim().toUpperCase()]?.type ?? 'ICON';
}

const ICONS: Record<string, string> = {
  MOTOR: 'cog',
  PUMP: 'rotate-cw',
  VALVE: 'wind',
  CONVEYOR: 'cog',
  FAN: 'fan',
  SENSOR: 'radio-tower',
  HEATER: 'flame',
  CIRCUIT_BREAKER: 'zap',
};
interface ConvertibleWidget {
  type: string;
  config?: Record<string, unknown>;
  props?: Record<string, unknown>;
  definition?: unknown;
}
/** Whether a type is retired (equipment or basic). */
export function isRetiredEquipmentType(type: string): boolean {
  return RETIRED_WIDGET_TYPES.includes(type.trim().toUpperCase());
}
/** IDs, geometry, actions, translations and every binding/transform are preserved verbatim. */
export function migrateRetiredEquipment<T extends ConvertibleWidget>(
  widget: T,
): T {
  const type = widget.type.trim().toUpperCase();
  if (!isRetiredEquipmentType(type))
    return migrateLegacySvgPipe(migrateLegacyScadaSymbol(widget));
  const original = widget.config ?? widget.props ?? {};
  const basic = BASIC_TARGETS[type];
  if (basic) {
    const overrides = Object.fromEntries(
      Object.entries(basic.config(original)).filter(
        ([, value]) => value !== undefined,
      ),
    );
    const result = {
      ...widget,
      type: basic.type,
      config: { ...original, ...overrides },
    };
    delete result.definition;
    return result;
  }
  let visual: Record<string, unknown>;
  if (type === 'TANK') {
    visual = {
      iconSet: 'scada',
      symbol:
        original.shape === 'rect'
          ? 'template-raw-water-basin'
          : 'template-water-tank',
      iconLevelProperty: 'value',
      iconLevelColorProperty: 'color',
      scadaLevelMin: original.min ?? 0,
      scadaLevelMax: original.max ?? 100,
      scadaLevelColor: original.fillColor ?? '#38bdf8',
      iconShowValue: true,
      // The template tanks show their name in the artwork instead of a label under the icon.
      ...(typeof original.label === 'string' && original.label
        ? { scadaTankTitle: original.label }
        : {}),
    };
  } else if (type === 'PIPE') {
    // A flexible pipe; a `flowing` binding keeps running the flow (condition mode).
    visual = {
      iconSet: 'pipe',
      pipeShape: original.direction === 'vertical' ? 'tb' : 'lr',
      pipeColor: original.color ?? '#94a3b8',
      flowColor: original.flowColor ?? '#38bdf8',
    };
  } else {
    visual = {
      iconSet: 'lucide',
      icon: ICONS[type],
      iconStatusEnabled: true,
      iconStatusProperty: type === 'VALVE' ? 'open' : 'running',
      ...(type === 'CIRCUIT_BREAKER'
        ? { iconStatusActiveStates: ['closed', 'on', '1', 'true'] }
        : type === 'VALVE'
          ? { iconStatusActiveStates: ['open', 'opened', '1', 'true', 'on'] }
          : {}),
      iconShowStatus:
        original.display !== 'symbol' && original.display !== '3d',
      iconHideGraphic: original.display === 'badge',
    };
  }
  const result = {
    ...widget,
    type: 'ICON',
    config: { ...original, ...visual },
  };
  delete result.definition;
  return result;
}

/** The self-drawn SCADA symbols left after the third-party library was dropped. */
export const SCADA_TEMPLATE_SYMBOLS: readonly string[] = [
  'template-motor-pump',
  'template-motor',
  'template-valve',
  'template-water-tank',
  'template-raw-water-basin',
];

/** Smart-resize keys of the old library symbols. */
const SCADA_RESIZE_KEYS = [
  'scadaResizeMode',
  'pipeThickness',
  'pipeCapSize',
  'pipeOutlineWidth',
];
/** Color zones of a library symbol (scada-svg.utils SCADA_ZONE_CONFIG_KEYS). */
const SCADA_ZONE_KEYS = [
  'scadaColorPrimary',
  'scadaColorSecondary',
  'scadaColorOutline',
  'scadaColorStatus',
];

/** Flexible pipe shape of an old pipe symbol id. */
function legacyPipeShape(id: string): string {
  if (id.includes('cross')) return 'lrtb';
  if (id.includes('bottom-tee')) return 'lrb';
  if (id.includes('top-tee')) return 'lrt';
  if (id.includes('left-tee')) return 'tbl';
  if (id.includes('right-tee')) return 'tbr';
  if (id.includes('bottom-right-elbow')) return 'rb';
  if (id.includes('left-bottom-elbow')) return 'lb';
  if (id.includes('left-top-elbow')) return 'lt';
  if (id.includes('top-right-elbow')) return 'rt';
  if (id.includes('drain') || id.includes('vertical')) return 'tb';
  return 'lr';
}

/** Config changes turning an old library symbol id into what replaces it. */
function legacySymbolTarget(
  id: string,
): { config: Record<string, unknown>; drop: string[] } | undefined {
  const symbol = (value: string) => ({
    config: { symbol: value },
    drop: SCADA_RESIZE_KEYS,
  });
  if (/^pid-comp|pump|^pid-pipi|^pid-misc[56]$/.test(id))
    return symbol('template-motor-pump');
  if (/^pid-motor$|^electrical-engine-hp$|^rotor-hp$/.test(id))
    return symbol('template-motor');
  if (/valve|preventer|waterstop/.test(id)) return symbol('template-valve');
  if (/^pool(-hp)?$/.test(id)) return symbol('template-raw-water-basin');
  if (/tank|separator/.test(id)) return symbol('template-water-tank');
  const drop = ['symbol', ...SCADA_RESIZE_KEYS, ...SCADA_ZONE_KEYS];
  if (/-pipe$|-connector-hp$/.test(id))
    return {
      config: { iconSet: 'pipe', pipeShape: legacyPipeShape(id) },
      drop,
    };
  if (/meter|scale/.test(id))
    return { config: { iconSet: 'gauge', gaugeStyle: 'classic' }, drop };
  return undefined;
}

/**
 * ICON widgets showing a symbol of the dropped third-party SCADA library
 * (ThingsBoard 3d/flat, FUXA pid) get the closest template symbol, a flexible
 * pipe or a gauge. Unknown ids stay (the web shows a placeholder). IDs,
 * geometry, bindings and actions are preserved; the web applies the same rules.
 */
export function migrateLegacyScadaSymbol<T extends ConvertibleWidget>(
  widget: T,
): T {
  if (widget.type.trim().toUpperCase() !== 'ICON') return widget;
  const key = widget.config ? 'config' : 'props';
  const config = widget[key];
  if (!config || config.iconSet !== 'scada') return widget;
  const id = config.symbol;
  if (typeof id !== 'string' || SCADA_TEMPLATE_SYMBOLS.includes(id))
    return widget;
  const target = legacySymbolTarget(id);
  if (!target) return widget;
  const next: Record<string, unknown> = { ...config };
  for (const drop of target.drop) delete next[drop];
  Object.assign(next, target.config);
  return { ...widget, [key]: next };
}

/** SVG code that retired PIPE widgets were converted to before flexible pipes replaced it. */
const LEGACY_SVG_PIPES: Record<string, string> = {
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 12" preserveAspectRatio="none"><rect x="0" y="1" width="100" height="10" rx="2" fill="currentColor"/></svg>':
    'lr',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 100" preserveAspectRatio="none"><rect x="1" y="0" width="10" height="100" rx="2" fill="currentColor"/></svg>':
    'tb',
};
const SVG_PIPE_KEYS = [
  'svg',
  'iconStatusEnabled',
  'iconStatusProperty',
  'iconShowStatus',
  'runningColor',
  'stoppedColor',
];

/**
 * A pipe saved as an SVG code icon (the earlier conversion of retired PIPE
 * widgets) becomes a flexible pipe. Other SVG code icons are kept as they
 * are. The web applies the same mapping.
 */
export function migrateLegacySvgPipe<T extends ConvertibleWidget>(
  widget: T,
): T {
  if (widget.type.trim().toUpperCase() !== 'ICON') return widget;
  const key = widget.config ? 'config' : 'props';
  const config = widget[key];
  const shape =
    config?.iconSet === 'svg' && typeof config.svg === 'string'
      ? LEGACY_SVG_PIPES[config.svg]
      : undefined;
  if (!config || !shape) return widget;
  const next: Record<string, unknown> = {
    ...config,
    iconSet: 'pipe',
    pipeShape: shape,
    pipeColor: config.stoppedColor ?? '#94a3b8',
    flowColor: config.runningColor ?? '#38bdf8',
  };
  for (const drop of SVG_PIPE_KEYS) delete next[drop];
  return { ...widget, [key]: next };
}

/** Convert saved widget collections and ScreenDocument references without editing immutable releases. */
export function migrateEquipmentDocument<T>(value: T): T {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    const next = value.map(migrateEquipmentDocument);
    return (next.some((item, i) => item !== value[i]) ? next : value) as T;
  }
  const source = value as Record<string, unknown>;
  let result = source;
  const set = (key: string, next: unknown) => {
    if (next === source[key]) return;
    if (result === source) result = { ...source };
    result[key] = next;
  };
  // User config, transforms, script code and action payloads remain verbatim.
  for (const [key, child] of Object.entries(source)) {
    if (
      !['config', 'props', 'bindings', 'actions', 'meta', 'manifest'].includes(
        key,
      )
    )
      set(key, migrateEquipmentDocument(child));
  }
  if (typeof source.type === 'string' && (source.config || source.props)) {
    result = migrateRetiredEquipment(
      result as unknown as ConvertibleWidget,
    ) as unknown as Record<string, unknown>;
  }
  const component = source.component as { id?: unknown } | undefined;
  if (
    typeof component?.id === 'string' &&
    component.id.startsWith('builtin:legacy.')
  ) {
    const type = component.id.slice('builtin:legacy.'.length);
    if (isRetiredEquipmentType(type)) {
      const converted = migrateRetiredEquipment({
        type,
        config: (source.props ?? {}) as Record<string, unknown>,
      });
      if (result === source) result = { ...source };
      result.component = {
        ...component,
        id: `builtin:legacy.${converted.type}`,
      };
      result.props = converted.config;
      if (source.meta && typeof source.meta === 'object')
        result.meta = { ...source.meta, legacyType: converted.type };
    }
  }
  return result as T;
}
