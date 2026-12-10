import type { WidgetConfig } from '../types'
import { isActiveState } from './widget-values.utils'

/** A finite number from a number or numeric text, else undefined. */
function numberOf(value: unknown): number | undefined {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isFinite(numeric) ? numeric : undefined
}

const MAX_MOVE = 100_000

/**
 * CSS transform of the dynamic properties of a widget (usually bound to tags):
 * `moveX`/`moveY` in pixels, `rotate` in degrees (around the center) and
 * `scale` as a factor (1 = design size). Undefined when none applies.
 */
export function widgetMotionTransform(config: WidgetConfig): string | undefined {
  const parts: string[] = []
  const x = numberOf(config.moveX)
  const y = numberOf(config.moveY)
  if ((x !== undefined && x !== 0) || (y !== undefined && y !== 0)) {
    const clamp = (value: number | undefined) => Math.min(MAX_MOVE, Math.max(-MAX_MOVE, value ?? 0))
    parts.push(`translate(${clamp(x)}px, ${clamp(y)}px)`)
  }
  const rotate = numberOf(config.rotate)
  if (rotate !== undefined && rotate % 360 !== 0) parts.push(`rotate(${rotate}deg)`)
  const scale = numberOf(config.scale)
  if (scale !== undefined && scale !== 1 && scale >= 0) parts.push(`scale(${Math.min(20, scale)})`)
  return parts.length ? parts.join(' ') : undefined
}

/** Blinking period in ms (`blinkPeriodMs`, 300–5000, default 1000) when `blink` is active, else undefined. */
export function widgetBlinkPeriod(config: WidgetConfig): number | undefined {
  if (!isActiveState(config.blink)) return undefined
  const period = numberOf(config.blinkPeriodMs)
  return period === undefined ? 1000 : Math.min(5000, Math.max(300, period))
}

/**
 * Period of one turn in ms (`spinPeriodMs`, 200–20000, default 2000) when `spin` is active, else
 * undefined. Negative when `spinReverse` is set (counter-clockwise).
 */
export function widgetSpinPeriod(config: WidgetConfig): number | undefined {
  if (!isActiveState(config.spin)) return undefined
  const period = numberOf(config.spinPeriodMs)
  const ms = period === undefined ? 2000 : Math.min(20000, Math.max(200, period))
  return config.spinReverse === true ? -ms : ms
}
