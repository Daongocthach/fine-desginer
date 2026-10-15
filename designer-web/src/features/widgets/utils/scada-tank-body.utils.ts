import {
  SCADA_LEVEL_DISPLAYS,
  SCADA_TANK_BODIES,
  SCADA_TANK_DEFAULTS,
  SCADA_TANK_KEYS,
  type ScadaLevelDisplay,
  type ScadaTankBody,
} from '../constants/scada-tank-body.constants'
import type { WidgetConfig } from '../types'
import { scadaZoneColorValue } from './scada-svg.utils'
import {
  SCADA_LEVEL_KEY,
  SCADA_LEVEL_MAX_KEY,
  SCADA_LEVEL_MIN_KEY,
  isScadaLevelEnabled,
  scadaLevelColorValue,
  scadaLevelDuration,
  scadaLevelFraction,
  scadaLevelWindow,
} from './scada-tank-level.utils'

export function scadaTankBody(symbolId: unknown): ScadaTankBody | undefined {
  return typeof symbolId === 'string' ? SCADA_TANK_BODIES[symbolId] : undefined
}

function finite(value: unknown): number | undefined {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isFinite(numeric) ? numeric : undefined
}

function r(value: number): number {
  return Math.round(value * 100) / 100
}

export interface TankBodyGeometry {
  /** Outline of the inside, in viewBox units. */
  path: string
  top: number
  bottom: number
  left: number
  right: number
}

/** Outline and bounds of a tank body for a drawing of `width` × `height` viewBox units. */
export function tankBodyGeometry(body: ScadaTankBody, width: number, height: number): TankBodyGeometry {
  const x = (percent: number) => (percent / 100) * width
  const y = (percent: number) => (percent / 100) * height
  if (body.shape === 'ellipse') {
    const cx = x(body.cx)
    const cy = y(body.cy)
    const rx = x(body.rx)
    const ry = y(body.ry)
    return {
      path: `M ${r(cx - rx)} ${r(cy)} A ${r(rx)} ${r(ry)} 0 1 0 ${r(cx + rx)} ${r(cy)} A ${r(rx)} ${r(ry)} 0 1 0 ${r(cx - rx)} ${r(cy)} Z`,
      top: cy - ry,
      bottom: cy + ry,
      left: cx - rx,
      right: cx + rx,
    }
  }
  if (body.shape === 'poly') {
    const xs: number[] = []
    const ys: number[] = []
    for (let i = 0; i + 1 < body.points.length; i += 2) {
      xs.push(x(body.points[i]))
      ys.push(y(body.points[i + 1]))
    }
    return {
      path: `M ${xs.map((value, i) => `${r(value)} ${r(ys[i])}`).join(' L ')} Z`,
      top: Math.min(...ys),
      bottom: Math.max(...ys),
      left: Math.min(...xs),
      right: Math.max(...xs),
    }
  }
  const left = x(body.x0)
  const right = x(body.x1)
  const top = y(body.y0)
  const bottom = y(body.y1)
  const rx = Math.min(x(body.rx ?? 0), (right - left) / 2)
  const ry = Math.min(y(body.ry ?? 0), (bottom - top) / 2)
  const arc = (toX: number, toY: number) =>
    rx > 0 && ry > 0 ? `A ${r(rx)} ${r(ry)} 0 0 1 ${r(toX)} ${r(toY)}` : `L ${r(toX)} ${r(toY)}`
  const roundBottom = body.shape === 'rect'
  const path = [
    `M ${r(left + rx)} ${r(top)}`,
    `H ${r(right - rx)}`,
    arc(right, top + ry),
    roundBottom ? `V ${r(bottom - ry)}` : `V ${r(bottom)}`,
    roundBottom ? arc(right - rx, bottom) : '',
    roundBottom ? `H ${r(left + rx)}` : `H ${r(left)}`,
    roundBottom ? arc(left, bottom - ry) : '',
    `V ${r(top + ry)}`,
    arc(left + rx, top),
    'Z',
  ]
    .filter(Boolean)
    .join(' ')
  return { path, top, bottom, left, right }
}

export type TankLevelStatus = 'normal' | 'high' | 'low'

export interface TankLiquidSettings {
  /** Level value (undefined: no reading). */
  value: number | undefined
  min: number
  max: number
  /** Share of the body, 0–1. */
  fraction: number
  status: TankLevelStatus
  color: string
  opacity: number
  wave: boolean
  durationMs: number
  /** Thresholds as shares of the body (undefined when not set). */
  highFraction?: number
  lowFraction?: number
  highColor: string
  lowColor: string
  trend: boolean
  display: ScadaLevelDisplay
  unit: string
  decimals: number
  scale: boolean
  title: string
}

function fractionOf(value: number, min: number, max: number): number {
  return max > min ? Math.max(0, Math.min(1, (value - min) / (max - min))) : 0
}

/** True when the tank shows its liquid in the body (default: on for tanks without a sight glass). */
export function isTankBodyLiquidOn(config: WidgetConfig): boolean {
  if (!isScadaLevelEnabled(config) || !scadaTankBody(config.symbol)) return false
  const setting = config[SCADA_TANK_KEYS.body]
  return typeof setting === 'boolean' ? setting : scadaLevelWindow(config.symbol) === undefined
}

export function readTankLiquid(config: WidgetConfig): TankLiquidSettings {
  const value = finite(config[SCADA_LEVEL_KEY])
  const min = finite(config[SCADA_LEVEL_MIN_KEY]) ?? 0
  const max = finite(config[SCADA_LEVEL_MAX_KEY]) ?? 100
  const high = finite(config[SCADA_TANK_KEYS.high])
  const low = finite(config[SCADA_TANK_KEYS.low])
  const highColor = scadaZoneColorValue(config[SCADA_TANK_KEYS.highColor]) ?? SCADA_TANK_DEFAULTS.highColor
  const lowColor = scadaZoneColorValue(config[SCADA_TANK_KEYS.lowColor]) ?? SCADA_TANK_DEFAULTS.lowColor
  const status: TankLevelStatus =
    value !== undefined && high !== undefined && value >= high
      ? 'high'
      : value !== undefined && low !== undefined && value <= low
        ? 'low'
        : 'normal'
  const display = config[SCADA_TANK_KEYS.display]
  const opacity = finite(config[SCADA_TANK_KEYS.opacity])
  const decimals = finite(config[SCADA_TANK_KEYS.decimals])
  return {
    value,
    min,
    max,
    fraction: scadaLevelFraction(config),
    status,
    color:
      status === 'high'
        ? highColor
        : status === 'low'
          ? lowColor
          : (scadaLevelColorValue(config) ?? SCADA_TANK_DEFAULTS.color),
    opacity: opacity === undefined ? SCADA_TANK_DEFAULTS.opacity : Math.max(0.1, Math.min(1, opacity)),
    wave: config[SCADA_TANK_KEYS.wave] !== false,
    durationMs: scadaLevelDuration(config),
    highFraction: high === undefined ? undefined : fractionOf(high, min, max),
    lowFraction: low === undefined ? undefined : fractionOf(low, min, max),
    highColor,
    lowColor,
    trend: config[SCADA_TANK_KEYS.trend] === true,
    // The template tanks show their level by default (their artwork has a readout panel).
    display: SCADA_LEVEL_DISPLAYS.includes(display as ScadaLevelDisplay)
      ? (display as ScadaLevelDisplay)
      : scadaTankBody(config.symbol)?.readout
        ? 'percent'
        : 'none',
    title: typeof config[SCADA_TANK_KEYS.title] === 'string' ? (config[SCADA_TANK_KEYS.title] as string).trim() : '',
    unit: typeof config[SCADA_TANK_KEYS.unit] === 'string' ? (config[SCADA_TANK_KEYS.unit] as string) : '',
    decimals: decimals === undefined ? 1 : Math.max(0, Math.min(4, Math.round(decimals))),
    scale:
      typeof config[SCADA_TANK_KEYS.scale] === 'boolean'
        ? config[SCADA_TANK_KEYS.scale] === true
        : scadaTankBody(config.symbol)?.scale === true,
  }
}

function formatNumber(value: number, decimals: number, locale?: string): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(
    value,
  )
}

/** Text of the level badge (`—` without a reading). */
export function tankLevelText(settings: TankLiquidSettings, locale?: string): string {
  if (settings.display === 'none') return ''
  if (settings.value === undefined) return '—'
  if (settings.display === 'percent') return `${formatNumber(settings.fraction * 100, 0, locale)} %`
  const text = formatNumber(settings.value, settings.decimals, locale)
  return settings.unit ? `${text} ${settings.unit}` : text
}

/** Labels of the scale: min, quarters and max in the level unit. */
export function tankScaleTicks(settings: TankLiquidSettings, locale?: string): { fraction: number; label: string }[] {
  const span = settings.max - settings.min
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: Math.abs(span) >= 20 ? 0 : 2 })
  return [0, 0.25, 0.5, 0.75, 1].map((fraction) => ({ fraction, label: format.format(settings.min + span * fraction) }))
}

/** Titles embedded in the two decorative tank assets. Empty overrides intentionally hide them. */
export function tankTitle(config: WidgetConfig): string {
  if (typeof config.scadaTankTitle === 'string') return config.scadaTankTitle
  if (config.symbol === 'template-water-tank') return 'BỒN NƯỚC SẠCH'
  if (config.symbol === 'template-raw-water-basin') return 'BỂ NƯỚC THÔ'
  return ''
}
