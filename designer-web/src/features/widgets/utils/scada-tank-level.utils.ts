/**
 * Level of the bundled SCADA tank symbols: value, range, speed and color. The liquid is drawn in
 * the tank body (SCADA_TANK_BODIES, ScadaTankLiquid).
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

/** Tank symbols with a level: those with a known body, where the liquid is drawn. */
export function supportsScadaLevel(symbolId: unknown): boolean {
  return typeof symbolId === 'string' && SCADA_TANK_BODIES[symbolId] !== undefined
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

/** Level as a share of the range, 0–1, from the value and its range (default 0–100). */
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

export function scadaLevelColorValue(config: WidgetConfig): string | undefined {
  return scadaZoneColorValue(config[SCADA_LEVEL_COLOR_KEY])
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
