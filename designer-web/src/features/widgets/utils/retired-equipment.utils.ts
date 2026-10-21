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
  if (!isRetiredEquipmentType(type)) return widget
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
      symbol: original.shape === 'rect' ? 'horizontal-tank' : 'cylindrical-tank',
      iconLevelProperty: 'value',
      iconLevelColorProperty: 'color',
      scadaLevelMin: original.min ?? 0,
      scadaLevelMax: original.max ?? 100,
      scadaLevelColor: original.fillColor ?? '#38bdf8',
      iconShowValue: true,
    }
  } else if (type === 'PIPE') {
    const vertical = original.direction === 'vertical'
    visual = {
      iconSet: 'svg',
      svg: vertical
        ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 100" preserveAspectRatio="none"><rect x="1" y="0" width="10" height="100" rx="2" fill="currentColor"/></svg>'
        : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 12" preserveAspectRatio="none"><rect x="0" y="1" width="100" height="10" rx="2" fill="currentColor"/></svg>',
      iconStatusEnabled: true,
      iconStatusProperty: 'flowing',
      iconShowStatus: false,
      runningColor: original.flowColor ?? '#38bdf8',
      stoppedColor: original.color ?? '#94a3b8',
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
