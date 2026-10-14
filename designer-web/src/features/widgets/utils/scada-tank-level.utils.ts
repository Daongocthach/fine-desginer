/**
 * Moving liquid level of the bundled SCADA tank symbols.
 *
 * The tank files draw a fixed liquid bar inside a sight glass (the gauge with the 0–100 scale).
 * The bar is two stacked `<rect>`s drawn upside down (`scale(1,-1)`), so growing their `height`
 * raises the level while the bottom edge stays. Only the part inside the glass is visible,
 * everything else is covered by the tank body, so 0 % and 100 % are the bottom and top of the
 * glass (measured on the drawings, in the viewBox units of each file).
 */
import type { WidgetConfig } from '../types'
import { scadaZoneColorValue } from './scada-svg.utils'
import { SCADA_TANK_BODIES } from '../constants/scada-tank-body.constants'

/** Config keys of the level (the first one is also the binding property name). */
export const SCADA_LEVEL_KEY = 'scadaLevel'
export const SCADA_LEVEL_MIN_KEY = 'scadaLevelMin'
export const SCADA_LEVEL_MAX_KEY = 'scadaLevelMax'
export const SCADA_LEVEL_MS_KEY = 'scadaLevelMs'
export const SCADA_LEVEL_COLOR_KEY = 'scadaLevelColor'

export const DEFAULT_SCADA_LEVEL_MS = 800
export const MAX_SCADA_LEVEL_MS = 10000

/** Marks the liquid rects in the drawn markup. */
export const SCADA_LIQUID_ATTRIBUTE = 'data-scada-liquid'

export interface ScadaLevelWindow {
  /** y of the 100 % mark (top of the sight glass). */
  top: number
  /** y of the 0 % mark (bottom of the sight glass). */
  bottom: number
}

/** Symbols with a level, measured from their drawings. */
export const SCADA_TANK_WINDOWS: Readonly<Record<string, ScadaLevelWindow>> = {
  'conical-tank': { top: 52, bottom: 638 },
  'cylindrical-tank': { top: 66, bottom: 968 },
  'horizontal-tank': { top: 27, bottom: 577 },
  'large-conical-tank': { top: 40, bottom: 1036 },
  'large-cylindrical-tank': { top: 57, bottom: 972 },
  'large-stand-cylindrical-tank': { top: 57, bottom: 972 },
  'large-stand-vertical-tank': { top: 195, bottom: 966 },
  'large-vertical-tank': { top: 195, bottom: 966 },
  'small-cylindrical-tank': { top: 43, bottom: 568 },
  'small-spherical-tank': { top: 26, bottom: 573 },
  'spherical-tank': { top: 27, bottom: 973 },
  'stand-cylindrical-tank': { top: 66, bottom: 968 },
  'stand-horizontal-tank': { top: 27, bottom: 577 },
  'stand-vertical-short-tank': { top: 135, bottom: 577 },
  'stand-vertical-tank': { top: 203, bottom: 968 },
  'vertical-short-tank': { top: 135, bottom: 577 },
  'vertical-tank': { top: 203, bottom: 968 },
}

export function scadaLevelWindow(symbolId: unknown): ScadaLevelWindow | undefined {
  return typeof symbolId === 'string' ? SCADA_TANK_WINDOWS[symbolId] : undefined
}

/** Tank symbols with a level: a sight glass (moving bar) and/or a known body (liquid in the tank). */
export function supportsScadaLevel(symbolId: unknown): boolean {
  return (
    scadaLevelWindow(symbolId) !== undefined ||
    (typeof symbolId === 'string' && SCADA_TANK_BODIES[symbolId] !== undefined)
  )
}

function finiteNumber(value: unknown): number | undefined {
  const number = typeof value === 'string' && value.trim() ? Number(value) : value
  return typeof number === 'number' && Number.isFinite(number) ? number : undefined
}

/** True when the widget shows a moving level: a tank symbol with a level value (static or bound). */
export function isScadaLevelEnabled(config: WidgetConfig): boolean {
  return (
    config.iconSet === 'scada' &&
    supportsScadaLevel(config.symbol) &&
    finiteNumber(config[SCADA_LEVEL_KEY]) !== undefined
  )
}

/** Level as a share of the glass, 0–1, from the value and its range (default 0–100). */
export function scadaLevelFraction(config: WidgetConfig): number {
  const value = finiteNumber(config[SCADA_LEVEL_KEY])
  const min = finiteNumber(config[SCADA_LEVEL_MIN_KEY]) ?? 0
  const max = finiteNumber(config[SCADA_LEVEL_MAX_KEY]) ?? 100
  if (value === undefined || max <= min) return 0
  return Math.max(0, Math.min(1, (value - min) / (max - min)))
}

/** Time the liquid takes to move to a new level, in ms. */
export function scadaLevelDuration(config: WidgetConfig): number {
  const ms = finiteNumber(config[SCADA_LEVEL_MS_KEY])
  return ms === undefined ? DEFAULT_SCADA_LEVEL_MS : Math.max(0, Math.min(MAX_SCADA_LEVEL_MS, ms))
}

/** Height of the liquid rects for `fraction` of the glass; `rectBottom` is the fixed bottom edge. */
export function scadaLiquidHeight(window: ScadaLevelWindow, rectBottom: number, fraction: number): number {
  const surface = window.bottom - fraction * (window.bottom - window.top)
  return Math.max(0, Math.round((rectBottom - surface) * 100) / 100)
}

export function scadaLevelColorValue(config: WidgetConfig): string | undefined {
  return scadaZoneColorValue(config[SCADA_LEVEL_COLOR_KEY])
}

/**
 * Marks the liquid rects of a (not yet id-prefixed) tank drawing and returns their bottom edge,
 * or null when the drawing has no liquid of the expected shape. The tinted rect precedes the
 * rect that carries the bubble pattern; both are moved together.
 */
export function markScadaLiquid(root: Element, color?: string): { rectBottom: number } | null {
  const pattern = [...root.querySelectorAll('rect')].find((rect) => rect.getAttribute('fill') === 'url(#liquid)')
  if (!pattern || pattern.getAttribute('transform')?.replace(/\s/g, '') !== 'scale(1,-1)') return null
  const y = Number(pattern.getAttribute('y'))
  if (!Number.isFinite(y)) return null
  const tint = pattern.previousElementSibling
  const sameBox =
    tint?.localName === 'rect' &&
    (['x', 'y', 'width', 'height', 'transform'] as const).every(
      (name) => tint.getAttribute(name) === pattern.getAttribute(name),
    )
  pattern.setAttribute(SCADA_LIQUID_ATTRIBUTE, '')
  if (sameBox && tint) {
    tint.setAttribute(SCADA_LIQUID_ATTRIBUTE, '')
    if (color) {
      tint.setAttribute('fill', color)
      tint.removeAttribute('style')
    }
  }
  return { rectBottom: -y }
}

/**
 * Config keys that hold the level value and its range. Tanks made from templates or migrated
 * from the old TANK widget read their level from `iconLevelProperty` (usually `value`) and their
 * range from `min` / `max`, which take precedence (see resolveIconConfig); the others use the
 * `scadaLevel*` keys.
 */
export function scadaLevelKeys(config: WidgetConfig): { value: string; min: string; max: string } {
  if (typeof config.iconLevelProperty === 'string' && config.iconLevelProperty)
    return {
      value: config.iconLevelProperty,
      min: config.min !== undefined || config[SCADA_LEVEL_MIN_KEY] === undefined ? 'min' : SCADA_LEVEL_MIN_KEY,
      max: config.max !== undefined || config[SCADA_LEVEL_MAX_KEY] === undefined ? 'max' : SCADA_LEVEL_MAX_KEY,
    }
  return { value: SCADA_LEVEL_KEY, min: SCADA_LEVEL_MIN_KEY, max: SCADA_LEVEL_MAX_KEY }
}

/** The config as the renderer sees the level (value and range under the `scadaLevel*` keys). */
export function scadaLevelView(config: WidgetConfig): WidgetConfig {
  if (typeof config.iconLevelProperty !== 'string' || !config.iconLevelProperty) return config
  const keys = scadaLevelKeys(config)
  return {
    ...config,
    [SCADA_LEVEL_KEY]: config[keys.value] ?? config[SCADA_LEVEL_KEY] ?? config.min ?? config[SCADA_LEVEL_MIN_KEY] ?? 0,
    [SCADA_LEVEL_MIN_KEY]: config[keys.min],
    [SCADA_LEVEL_MAX_KEY]: config[keys.max],
  }
}
