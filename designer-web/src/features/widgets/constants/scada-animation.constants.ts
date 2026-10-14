/**
 * Animation of SCADA symbols (ICON widget, `iconSet: 'scada'`): a layer drawn over the bundled
 * drawing, in the drawing's own coordinates, so it follows the symbol when the widget is resized.
 *
 * - `spin`     a rotating impeller over the pump casing / fan;
 * - `pulse`    a glow pulsing around the whole symbol;
 * - `vibrate`  a small shake of the whole symbol;
 * - `bubbles`  bubbles rising inside the tank;
 * - `fill`     chevrons moving up (filling);
 * - `drain`    chevrons moving down (draining).
 *
 * Positions are in percent of the drawing: the center (X, Y) and the size (W, H) of the area the
 * effect uses (for `spin`, W is the impeller diameter).
 */
export type ScadaAnimationEffect = 'spin' | 'pulse' | 'vibrate' | 'bubbles' | 'fill' | 'drain'

export const SCADA_ANIMATION_EFFECTS: readonly ScadaAnimationEffect[] = [
  'spin',
  'pulse',
  'vibrate',
  'bubbles',
  'fill',
  'drain',
]

/** Effects drawn in an area of the drawing (the others act on the whole symbol). */
export const SCADA_AREA_EFFECTS: readonly ScadaAnimationEffect[] = ['spin', 'bubbles', 'fill', 'drain']

/** When the animation runs, like the flow of the flexible pipes. Unset = off (older widgets). */
export type ScadaAnimationMode = 'auto' | 'condition' | 'off'

export const SCADA_ANIMATION_MODES: readonly ScadaAnimationMode[] = ['auto', 'condition', 'off']

export const SCADA_ANIM_KEYS = {
  mode: 'animMode',
  /** Bound condition (binding property) of the `condition` mode. */
  active: 'animActive',
  effect: 'animEffect',
  color: 'animColor',
  /** Speed factor (1 = normal). */
  speed: 'animSpeed',
  x: 'animX',
  y: 'animY',
  width: 'animW',
  height: 'animH',
} as const

export interface ScadaAnimationPreset {
  effect: ScadaAnimationEffect
  x: number
  y: number
  width: number
  height: number
  color: string
  /** Disk drawn under a spinning impeller (covers the still blades of the drawing). */
  disk?: string
}

export const SCADA_ANIM_LIMITS = {
  speed: { min: 0.1, max: 5 },
  position: { min: 0, max: 100 },
  size: { min: 2, max: 100 },
}

const PUMP_GREEN = '#bbf7d0'

/** Measured on the drawings (percent of the viewBox). */
export const SCADA_ANIMATION_PRESETS: Readonly<Record<string, ScadaAnimationPreset>> = {
  'centrifugal-pump': { effect: 'spin', x: 50, y: 47, width: 52, height: 52, color: PUMP_GREEN, disk: '#15803d' },
  'pump-hp': { effect: 'spin', x: 46.4, y: 46.4, width: 53, height: 53, color: '#334155', disk: '#ffffff' },
  'heat-pump-hp': { effect: 'spin', x: 67.7, y: 47.3, width: 43, height: 43, color: '#334155', disk: '#ffffff' },
  'left-heat-pump': { effect: 'spin', x: 66, y: 47, width: 38, height: 38, color: '#16a34a', disk: '#f1f5f9' },
  'right-heat-pump': { effect: 'spin', x: 34.5, y: 47, width: 38, height: 38, color: '#16a34a', disk: '#f1f5f9' },
  'template-motor-pump': { effect: 'spin', x: 26, y: 49.5, width: 20, height: 20, color: '#e2e8f0', disk: '#334155' },
  'template-water-tank': { effect: 'bubbles', x: 50, y: 64, width: 56, height: 44, color: '#e0f2fe' },
  'template-raw-water-basin': { effect: 'bubbles', x: 50, y: 72, width: 64, height: 38, color: '#e0f2fe' },
}

export const DEFAULT_PUMP_ANIMATION: ScadaAnimationPreset = {
  effect: 'pulse',
  x: 50,
  y: 50,
  width: 40,
  height: 40,
  color: '#22c55e',
}

export const DEFAULT_TANK_ANIMATION: ScadaAnimationPreset = {
  effect: 'bubbles',
  x: 42,
  y: 55,
  width: 50,
  height: 70,
  color: '#7dd3fc',
}

export const DEFAULT_SCADA_ANIMATION: ScadaAnimationPreset = { ...DEFAULT_PUMP_ANIMATION }
