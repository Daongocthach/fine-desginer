import {
  DIAL_DEFAULTS,
  DIAL_KEYS,
  DIAL_STYLES,
  type DialStyle,
  type DialStyleDefinition,
} from '../constants/scada-dial.constants'
import type { WidgetConfig } from '../types'

const STYLE_BY_ID = new Map(DIAL_STYLES.map((style) => [style.id, style]))

export function dialStyleOf(id: unknown): DialStyleDefinition {
  return (typeof id === 'string' && STYLE_BY_ID.get(id as DialStyle)) || STYLE_BY_ID.get(DIAL_DEFAULTS.style)!
}

function finite(value: unknown): number | undefined {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isFinite(numeric) ? numeric : undefined
}

export type DialStatus = 'normal' | 'low' | 'high'

export interface DialSettings {
  style: DialStyleDefinition
  /** Reading (undefined: no value). */
  value: number | undefined
  min: number
  max: number
  unit: string
  decimals: number
  label: string
  unitColor?: string
  low?: number
  high?: number
  majorTicks: number
  needleColor?: string
  status: DialStatus
  /** Needle position, 0–1 of the scale (clamped). */
  fraction: number
}

export function readDialSettings(config: WidgetConfig): DialSettings {
  const min = finite(config[DIAL_KEYS.min]) ?? DIAL_DEFAULTS.min
  const rawMax = finite(config[DIAL_KEYS.max]) ?? DIAL_DEFAULTS.max
  const max = rawMax > min ? rawMax : min + 1
  const value = finite(config[DIAL_KEYS.value])
  const low = finite(config[DIAL_KEYS.low])
  const high = finite(config[DIAL_KEYS.high])
  const decimals = finite(config[DIAL_KEYS.decimals])
  const ticks = finite(config[DIAL_KEYS.majorTicks])
  const needle = config[DIAL_KEYS.needleColor]
  return {
    style: dialStyleOf(config[DIAL_KEYS.style]),
    value,
    min,
    max,
    unit: typeof config[DIAL_KEYS.unit] === 'string' ? (config[DIAL_KEYS.unit] as string) : '',
    decimals: decimals === undefined ? DIAL_DEFAULTS.decimals : Math.max(0, Math.min(4, Math.round(decimals))),
    label: typeof config[DIAL_KEYS.label] === 'string' ? (config[DIAL_KEYS.label] as string).trim() : '',
    unitColor:
      typeof config[DIAL_KEYS.unitColor] === 'string' && (config[DIAL_KEYS.unitColor] as string).trim()
        ? (config[DIAL_KEYS.unitColor] as string)
        : undefined,
    low,
    high,
    majorTicks: ticks === undefined ? DIAL_DEFAULTS.majorTicks : Math.max(2, Math.min(12, Math.round(ticks))),
    needleColor: typeof needle === 'string' && needle.trim() ? needle : undefined,
    status:
      value !== undefined && high !== undefined && value >= high
        ? 'high'
        : value !== undefined && low !== undefined && value <= low
          ? 'low'
          : 'normal',
    fraction: value === undefined ? 0 : Math.max(0, Math.min(1, (value - min) / (max - min))),
  }
}

/** Angle (degrees, 0 = up, clockwise) of a share of the scale. */
export function dialAngle(style: DialStyleDefinition, fraction: number): number {
  return -style.sweep / 2 + style.sweep * Math.max(0, Math.min(1, fraction))
}

/** Labels of the major ticks, in the value unit. */
export function dialTickLabels(settings: DialSettings, locale?: string): string[] {
  const span = settings.max - settings.min
  const step = span / settings.majorTicks
  const decimals = Number.isInteger(step) && Number.isInteger(settings.min) ? 0 : Math.abs(step) >= 1 ? 1 : 2
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: decimals })
  return Array.from({ length: settings.majorTicks + 1 }, (_, index) => format.format(settings.min + step * index))
}

/** Text of the digital readout (`—` without a reading). */
export function dialValueText(settings: DialSettings, locale?: string): string {
  if (settings.value === undefined) return '—'
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: settings.decimals,
    maximumFractionDigits: settings.decimals,
  }).format(settings.value)
}

/** Frame and config of a new dial. */
export function dialInsertDefaults(style: DialStyle, width = 160) {
  const definition = dialStyleOf(style)
  return {
    size: { width, height: Math.round((width * definition.height) / definition.width) },
    config: {
      iconSet: 'gauge',
      [DIAL_KEYS.style]: definition.id,
      [DIAL_KEYS.value]: DIAL_DEFAULTS.value,
      [DIAL_KEYS.min]: DIAL_DEFAULTS.min,
      [DIAL_KEYS.max]: DIAL_DEFAULTS.max,
      [DIAL_KEYS.unit]: 'bar',
    } as WidgetConfig,
  }
}
