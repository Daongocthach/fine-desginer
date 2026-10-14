/**
 * Dial gauges of the ICON widget (`iconSet: 'gauge'`): only the round face of a gauge (bezel,
 * scale, needle), drawn in code so value, range and unit are configurable and the needle moves
 * with a bound tag.
 */
export type DialStyle = 'classic' | 'dark' | 'industrial' | 'semi' | 'flat'

export interface DialStyleDefinition {
  id: DialStyle
  /** Angle of the scale, centered on the top (degrees). */
  sweep: number
  /** Drawing size (viewBox units); the semicircle is wider than tall. */
  width: number
  height: number
}

export const DIAL_STYLES: readonly DialStyleDefinition[] = [
  { id: 'classic', sweep: 270, width: 200, height: 200 },
  { id: 'dark', sweep: 270, width: 200, height: 200 },
  { id: 'industrial', sweep: 270, width: 200, height: 200 },
  { id: 'semi', sweep: 180, width: 200, height: 140 },
  { id: 'flat', sweep: 270, width: 200, height: 200 },
]

/** Config keys (value, min, max, unit and decimals are the widget's generic keys). */
export const DIAL_KEYS = {
  style: 'gaugeStyle',
  value: 'value',
  min: 'min',
  max: 'max',
  unit: 'unit',
  decimals: 'decimals',
  label: 'gaugeLabel',
  unitColor: 'gaugeUnitColor',
  low: 'gaugeLow',
  high: 'gaugeHigh',
  majorTicks: 'gaugeMajorTicks',
  needleColor: 'gaugeNeedleColor',
} as const

export const DIAL_DEFAULTS = {
  style: 'classic' as DialStyle,
  min: 0,
  max: 10,
  value: 4,
  decimals: 1,
  majorTicks: 5,
  lowColor: '#f59e0b',
  highColor: '#ef4444',
  normalColor: '#22c55e',
}
