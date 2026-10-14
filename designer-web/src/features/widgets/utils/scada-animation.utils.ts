import type { TagValueSnapshot } from '@/features/tags/types'
import {
  DEFAULT_PUMP_ANIMATION,
  DEFAULT_SCADA_ANIMATION,
  DEFAULT_TANK_ANIMATION,
  SCADA_ANIMATION_EFFECTS,
  SCADA_ANIMATION_MODES,
  SCADA_ANIMATION_PRESETS,
  SCADA_ANIM_KEYS,
  SCADA_ANIM_LIMITS,
  type ScadaAnimationEffect,
  type ScadaAnimationMode,
  type ScadaAnimationPreset,
} from '../constants/scada-animation.constants'
import type { DesignerWidget, WidgetConfig } from '../types'
import { bindingDataState } from './data-state.utils'
import { scadaSymbol } from './scada-symbols.utils'
import { isActiveState } from './widget-values.utils'

/** Default effect, area and colors of a symbol: measured for known pumps, else by category. */
export function scadaAnimationPreset(symbolId: unknown): ScadaAnimationPreset {
  if (typeof symbolId === 'string' && SCADA_ANIMATION_PRESETS[symbolId]) return SCADA_ANIMATION_PRESETS[symbolId]
  const category = scadaSymbol(symbolId)?.category
  if (category === 'tanks') return DEFAULT_TANK_ANIMATION
  if (category === 'pumps' || category === 'compressors') return DEFAULT_PUMP_ANIMATION
  return DEFAULT_SCADA_ANIMATION
}

/** Run mode; widgets saved before the setting do not animate. */
export function scadaAnimationModeOf(config: WidgetConfig): ScadaAnimationMode {
  const mode = config[SCADA_ANIM_KEYS.mode]
  return SCADA_ANIMATION_MODES.includes(mode as ScadaAnimationMode) ? (mode as ScadaAnimationMode) : 'off'
}

function finite(value: unknown): number | undefined {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isFinite(numeric) ? numeric : undefined
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export interface ScadaAnimationSettings {
  effect: ScadaAnimationEffect
  color: string
  disk?: string
  /** Speed factor (1 = normal). */
  speed: number
  /** Area in percent of the drawing: center and size. */
  x: number
  y: number
  width: number
  height: number
}

export function readScadaAnimation(config: WidgetConfig): ScadaAnimationSettings {
  const preset = scadaAnimationPreset(config.symbol)
  const effect = config[SCADA_ANIM_KEYS.effect]
  const chosen = SCADA_ANIMATION_EFFECTS.includes(effect as ScadaAnimationEffect)
    ? (effect as ScadaAnimationEffect)
    : preset.effect
  const color = config[SCADA_ANIM_KEYS.color]
  const position = (key: string, fallback: number) =>
    clamp(finite(config[key]) ?? fallback, SCADA_ANIM_LIMITS.position.min, SCADA_ANIM_LIMITS.position.max)
  const size = (key: string, fallback: number) =>
    clamp(finite(config[key]) ?? fallback, SCADA_ANIM_LIMITS.size.min, SCADA_ANIM_LIMITS.size.max)
  return {
    effect: chosen,
    color: typeof color === 'string' && color.trim() ? color : preset.color,
    // A custom color also paints the disk of a spinning impeller only when the preset has one.
    disk: preset.disk,
    speed: clamp(finite(config[SCADA_ANIM_KEYS.speed]) ?? 1, SCADA_ANIM_LIMITS.speed.min, SCADA_ANIM_LIMITS.speed.max),
    x: position(SCADA_ANIM_KEYS.x, preset.x),
    y: position(SCADA_ANIM_KEYS.y, preset.y),
    width: size(SCADA_ANIM_KEYS.width, preset.width),
    height: size(SCADA_ANIM_KEYS.height, preset.height),
  }
}

const RUNNING_STATES = ['running', 'open', 'on']

/**
 * Whether the animation of a SCADA symbol runs now. `auto` always, `off` never; `condition`
 * follows the condition bound on `animActive`, or, without one, the device status of the icon
 * (running/open/on). At runtime a condition without a usable result stops the animation; the
 * designer canvas keeps animating so the effect can be seen while designing.
 */
export function isScadaAnimationRunning(
  widget: DesignerWidget,
  options: { runtime?: boolean; snapshot?: TagValueSnapshot; values?: Record<string, unknown> } = {},
): boolean {
  const config = widget.config
  const mode = scadaAnimationModeOf(config)
  if (mode !== 'condition') return mode === 'auto'
  const state = bindingDataState(widget, SCADA_ANIM_KEYS.active, options.snapshot)
  if (state !== 'unbound') {
    const result = options.values?.[SCADA_ANIM_KEYS.active]
    if (result !== undefined && result !== null && (state === 'good' || state === 'uncertain'))
      return isActiveState(result)
    return !options.runtime
  }
  if (config.iconStatusEnabled === true && typeof config.iconResolvedState === 'string')
    return RUNNING_STATES.includes(config.iconResolvedState)
  return !options.runtime
}
