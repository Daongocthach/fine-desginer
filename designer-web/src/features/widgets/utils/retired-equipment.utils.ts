/**
 * One-way, read-time conversion of retired widget types (equipment and basic widgets).
 * No renderer or catalog entry remains for them; the server applies the same mapping.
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
  'IMAGE_CHANGER',
  'TEXT_INPUT',
  'NUMERIC_INPUT',
  'RADIO_GROUP',
  'CHECKBOX_GROUP',
  'LED',
  'INDICATOR',
  'GAUGE',
  'LINEAR_GAUGE',
  'DURATION_DISPLAY',
  'QUALITY_DISPLAY',
  'OPC_UA_DASHBOARD',
] as const
const ICONS: Record<string, string> = {
  MOTOR: 'cog',
  PUMP: 'rotate-cw',
  VALVE: 'wind',
  CONVEYOR: 'cog',
  FAN: 'fan',
  SENSOR: 'radio-tower',
  HEATER: 'flame',
  CIRCUIT_BREAKER: 'zap',
}
type Config = Record<string, unknown>
/** Retired basic widgets: replacement type and the config keys written over the original. */
const BASIC_WIDGETS: Record<string, { type: string; overrides: (original: Config) => Config }> = {
  OPC_UA_DASHBOARD: {
    type: 'TAG_TABLE',
    overrides: () => ({ rowSource: 'tags', tagColumns: ['name', 'value', 'quality', 'updatedAt'], pageSize: 20 }),
  },
  IMAGE_CHANGER: { type: 'IMAGE', overrides: () => ({}) },
  TEXT_INPUT: { type: 'INPUT', overrides: () => ({ inputType: 'text' }) },
  NUMERIC_INPUT: { type: 'INPUT', overrides: () => ({ inputType: 'number' }) },
  RADIO_GROUP: { type: 'SELECT', overrides: () => ({}) },
  CHECKBOX_GROUP: { type: 'NUMERIC_VALUE', overrides: () => ({ format: 'text' }) },
  LED: { type: 'ICON', overrides: statusDot },
  INDICATOR: { type: 'ICON', overrides: statusDot },
  GAUGE: {
    type: 'ICON',
    overrides: (original) => ({
      iconSet: 'gauge',
      gaugeLabel: typeof original.label === 'string' ? original.label : '',
    }),
  },
  LINEAR_GAUGE: {
    type: 'PROGRESS_BAR',
    overrides: (original) => ({ unit: typeof original.unit === 'string' ? original.unit : '', showValue: true }),
  },
  DURATION_DISPLAY: { type: 'NUMERIC_VALUE', overrides: () => ({ format: 'duration' }) },
  QUALITY_DISPLAY: { type: 'NUMERIC_VALUE', overrides: () => ({ format: 'number' }) },
}
function statusDot(original: Config): Config {
  return {
    iconSet: 'lucide',
    icon: 'circle-dot',
    iconStatusEnabled: true,
    iconStatusProperty: 'value',
    iconShowStatus: original.showStateText === true || original.strictData === true,
    runningColor: original.colorOn ?? '#22c55e',
    stoppedColor: original.colorOff ?? '#475569',
    noDataColor: original.colorNoData ?? '#94a3b8',
  }
}
interface ConvertibleWidget {
  type: string
  config?: Record<string, unknown>
  props?: Record<string, unknown>
  definition?: unknown
}
export function isRetiredEquipmentType(type: string): boolean {
  return (RETIRED_EQUIPMENT_TYPES as readonly string[]).includes(type.trim().toUpperCase())
}
/** IDs, geometry, actions, translations and every binding/transform are preserved verbatim. */
export function migrateRetiredEquipment<T extends ConvertibleWidget>(widget: T): T {
  const type = widget.type.trim().toUpperCase()
  if (!isRetiredEquipmentType(type)) return migrateLegacySvgPipe(migrateLegacyScadaSymbol(widget))
  const original = widget.config ?? widget.props ?? {}
  const basic = BASIC_WIDGETS[type]
  let targetType = 'ICON'
  let visual: Record<string, unknown>
  if (basic) {
    targetType = basic.type
    visual = Object.fromEntries(Object.entries(basic.overrides(original)).filter(([, value]) => value !== undefined))
  } else if (type === 'TANK') {
    visual = {
      iconSet: 'scada',
      symbol: original.shape === 'rect' ? 'template-raw-water-basin' : 'template-water-tank',
      iconLevelProperty: 'value',
      iconLevelColorProperty: 'color',
      scadaLevelMin: original.min ?? 0,
      scadaLevelMax: original.max ?? 100,
      scadaLevelColor: original.fillColor ?? '#38bdf8',
      iconShowValue: true,
      // The template tanks show their name in the artwork instead of a label under the icon.
      ...(typeof original.label === 'string' && original.label ? { scadaTankTitle: original.label } : {}),
    }
  } else if (type === 'PIPE') {
    // A flexible pipe; a `flowing` binding keeps running the flow (condition mode).
    visual = {
      iconSet: 'pipe',
      pipeShape: original.direction === 'vertical' ? 'tb' : 'lr',
      pipeColor: original.color ?? '#94a3b8',
      flowColor: original.flowColor ?? '#38bdf8',
    }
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
      iconShowStatus: original.display !== 'symbol' && original.display !== '3d',
      iconHideGraphic: original.display === 'badge',
    }
  }
  const result = { ...widget, type: targetType, config: { ...original, ...visual } }
  delete result.definition
  return result
}

/** Symbols drawn for FINE Designer; every other `symbol` comes from the retired third-party library. */
const TEMPLATE_SYMBOLS = new Set([
  'template-motor-pump',
  'template-motor',
  'template-valve',
  'template-water-tank',
  'template-raw-water-basin',
])
/** Smart-resize settings of the retired library pipes, and the per-zone colors of a symbol. */
const STRETCH_KEYS = ['scadaResizeMode', 'pipeThickness', 'pipeCapSize', 'pipeOutlineWidth']
const ZONE_KEYS = ['scadaColorPrimary', 'scadaColorSecondary', 'scadaColorOutline', 'scadaColorStatus']
/** Flexible pipe shape of a retired library pipe or connector. */
function legacyPipeShape(id: string): string {
  if (id.includes('cross')) return 'lrtb'
  const fittings: Array<[string, string]> = [
    ['bottom-tee', 'lrb'],
    ['top-tee', 'lrt'],
    ['left-tee', 'tbl'],
    ['right-tee', 'tbr'],
    ['bottom-right-elbow', 'rb'],
    ['left-bottom-elbow', 'lb'],
    ['left-top-elbow', 'lt'],
    ['top-right-elbow', 'rt'],
  ]
  const fitting = fittings.find(([name]) => id.includes(name))
  if (fitting) return fitting[1]
  return id.includes('drain') || id.includes('vertical') ? 'tb' : 'lr'
}
/** Config keys written over a retired library symbol, or null when it has no replacement. */
function legacySymbolOverrides(id: string): Config | null {
  if (/^pid-comp|pump|^pid-pipi|^pid-misc[56]$/.test(id)) return { symbol: 'template-motor-pump' }
  if (/^pid-motor$|^electrical-engine-hp$|^rotor-hp$/.test(id)) return { symbol: 'template-motor' }
  if (/valve|preventer|waterstop/.test(id)) return { symbol: 'template-valve' }
  if (/^pool(-hp)?$/.test(id)) return { symbol: 'template-raw-water-basin' }
  if (/tank|separator/.test(id)) return { symbol: 'template-water-tank' }
  if (/-pipe$|-connector-hp$/.test(id)) return { iconSet: 'pipe', pipeShape: legacyPipeShape(id) }
  if (/meter|scale/.test(id)) return { iconSet: 'gauge', gaugeStyle: 'classic' }
  return null
}
/**
 * One-way, read-time conversion of an ICON whose SCADA symbol came from the retired third-party
 * library (ThingsBoard / FUXA): pumps, motors, valves and tanks become the matching template,
 * pipes a flexible pipe and meters a dial gauge. A symbol without a replacement is kept (the
 * renderer shows a placeholder with its id). The server applies the same mapping.
 */
export function migrateLegacyScadaSymbol<T extends ConvertibleWidget>(widget: T): T {
  if (widget.type.trim().toUpperCase() !== 'ICON') return widget
  const original = widget.config ?? widget.props
  const id = original?.symbol
  if (!original || original.iconSet !== 'scada' || typeof id !== 'string' || TEMPLATE_SYMBOLS.has(id)) return widget
  const overrides = legacySymbolOverrides(id)
  if (!overrides) return widget
  const config: Config = { ...original, ...overrides }
  for (const key of STRETCH_KEYS) delete config[key]
  if (overrides.iconSet) {
    delete config.symbol
    for (const key of ZONE_KEYS) delete config[key]
  }
  return widget.config ? { ...widget, config } : { ...widget, props: config }
}

/** SVG code that retired PIPE widgets were converted to before flexible pipes replaced it. */
const LEGACY_SVG_PIPES: Record<string, string> = {
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 12" preserveAspectRatio="none"><rect x="0" y="1" width="100" height="10" rx="2" fill="currentColor"/></svg>':
    'lr',
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 100" preserveAspectRatio="none"><rect x="1" y="0" width="10" height="100" rx="2" fill="currentColor"/></svg>':
    'tb',
}
const SVG_PIPE_KEYS = [
  'svg',
  'iconStatusEnabled',
  'iconStatusProperty',
  'iconShowStatus',
  'runningColor',
  'stoppedColor',
]
/**
 * One-way, read-time conversion of a pipe saved as an SVG code icon (the earlier conversion of
 * retired PIPE widgets) into a flexible pipe. Other SVG code icons are kept as they are. The
 * server applies the same mapping.
 */
export function migrateLegacySvgPipe<T extends ConvertibleWidget>(widget: T): T {
  if (widget.type.trim().toUpperCase() !== 'ICON') return widget
  const original = widget.config ?? widget.props
  const shape =
    original?.iconSet === 'svg' && typeof original.svg === 'string' ? LEGACY_SVG_PIPES[original.svg] : undefined
  if (!original || !shape) return widget
  const config: Config = {
    ...original,
    iconSet: 'pipe',
    pipeShape: shape,
    pipeColor: original.stoppedColor ?? '#94a3b8',
    flowColor: original.runningColor ?? '#38bdf8',
  }
  for (const key of SVG_PIPE_KEYS) delete config[key]
  return widget.config ? { ...widget, config } : { ...widget, props: config }
}
