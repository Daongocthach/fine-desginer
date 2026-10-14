import {
  PIPE_DEFAULTS,
  PIPE_FLOW_ANIMATIONS,
  PIPE_KEYS,
  PIPE_LIMITS,
  PIPE_SHAPES,
  PIPE_FLOW_MODES,
  type PipeFlowAnimation,
  type PipeFlowMode,
  type PipeRenderStyle,
  type PipeShape,
  type PipeShapeDefinition,
  type PipeSide,
} from '../constants/flex-pipe.constants'
import type { DesignerWidget, WidgetConfig } from '../types'
import type { TagValueSnapshot } from '@/features/tags/types'
import { bindingDataState } from './data-state.utils'
import { isActiveState } from './widget-values.utils'

const SHAPE_BY_ID = new Map(PIPE_SHAPES.map((shape) => [shape.id, shape]))

export function pipeShapeOf(id: unknown): PipeShapeDefinition {
  return (typeof id === 'string' && SHAPE_BY_ID.get(id as PipeShape)) || SHAPE_BY_ID.get(PIPE_DEFAULTS.shape)!
}

export function isPipeShape(id: unknown): id is PipeShape {
  return typeof id === 'string' && SHAPE_BY_ID.has(id as PipeShape)
}

function finite(value: unknown): number | undefined {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isFinite(numeric) ? numeric : undefined
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function color(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value : fallback
}

/** Everything the renderer needs, read from a (possibly tag-bound) widget config. */
export interface PipeSettings {
  shape: PipeShapeDefinition
  diameter: number
  /** Bend radius of an elbow (centerline); clamped to the frame by the geometry. */
  bendRadius: number
  color: string
  render: PipeRenderStyle
  flanges: boolean
  inlet: PipeSide
  mode: PipeFlowMode
  flowing: boolean
  reverse: boolean
  animation: PipeFlowAnimation
  flowColor: string
  /** Pixels per second. */
  speed: number
  /** Fraction of the bore (0.1–1). */
  size: number
  /** Distance between marks in pixels. */
  spacing: number
  fluidFill: boolean
}

export function readPipeSettings(config: WidgetConfig): PipeSettings {
  const shape = pipeShapeOf(config[PIPE_KEYS.shape])
  const diameter = clamp(
    finite(config[PIPE_KEYS.diameter]) ?? PIPE_DEFAULTS.diameter,
    PIPE_LIMITS.diameter.min,
    PIPE_LIMITS.diameter.max,
  )
  const inlet = config[PIPE_KEYS.inlet]
  const animation = config[PIPE_KEYS.animation]
  const flowing = config[PIPE_KEYS.flowing]
  const rawMode = config[PIPE_KEYS.mode]
  const mode: PipeFlowMode = PIPE_FLOW_MODES.includes(rawMode as PipeFlowMode) ? (rawMode as PipeFlowMode) : 'condition'
  return {
    shape,
    diameter,
    bendRadius: clamp(
      finite(config[PIPE_KEYS.bendRadius]) ?? diameter,
      PIPE_LIMITS.bendRadius.min,
      PIPE_LIMITS.bendRadius.max,
    ),
    color: color(config[PIPE_KEYS.color], PIPE_DEFAULTS.color),
    render: config[PIPE_KEYS.render] === 'flat' ? 'flat' : '3d',
    flanges: config[PIPE_KEYS.flanges] === true,
    inlet: typeof inlet === 'string' && shape.sides.includes(inlet as PipeSide) ? (inlet as PipeSide) : shape.sides[0],
    mode,
    // `auto` ignores any tag; without a value, a conditional pipe flows (the designer shows the animation).
    flowing: mode === 'auto' ? true : mode === 'off' ? false : flowing === undefined ? true : isActiveState(flowing),
    // A negative flow value runs the other way (on top of the manual reverse setting).
    reverse: isActiveState(config[PIPE_KEYS.reverse]) !== (finite(config[PIPE_KEYS.flowValue]) ?? 0) < 0,
    animation: PIPE_FLOW_ANIMATIONS.includes(animation as PipeFlowAnimation)
      ? (animation as PipeFlowAnimation)
      : PIPE_DEFAULTS.animation,
    flowColor: color(config[PIPE_KEYS.flowColor], PIPE_DEFAULTS.flowColor),
    speed: clamp(finite(config[PIPE_KEYS.speed]) ?? PIPE_DEFAULTS.speed, PIPE_LIMITS.speed.min, PIPE_LIMITS.speed.max),
    size: clamp(finite(config[PIPE_KEYS.size]) ?? PIPE_DEFAULTS.size, PIPE_LIMITS.size.min, PIPE_LIMITS.size.max) / 100,
    spacing:
      clamp(
        finite(config[PIPE_KEYS.spacing]) ?? PIPE_DEFAULTS.spacing,
        PIPE_LIMITS.spacing.min,
        PIPE_LIMITS.spacing.max,
      ) * diameter,
    fluidFill: config[PIPE_KEYS.fluidFill] !== false,
  }
}

export interface Point {
  x: number
  y: number
}

/** One directed stretch of the pipe (from the inlet towards an outlet) with its length. */
export interface PipeRun {
  d: string
  length: number
}

export interface PipeGeometry {
  /** Every run in one path: the pipe body. */
  body: string
  runs: PipeRun[]
  ports: { side: PipeSide; point: Point }[]
  /** Width of the bore (inside of the pipe wall). */
  bore: number
}

const DIRECTION: Readonly<Record<PipeSide, Point>> = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
}

const OPPOSITE: Readonly<Record<PipeSide, PipeSide>> = {
  left: 'right',
  right: 'left',
  top: 'bottom',
  bottom: 'top',
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}

function pt(point: Point): string {
  return `${round(point.x)} ${round(point.y)}`
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function pipePort(side: PipeSide, width: number, height: number): Point {
  switch (side) {
    case 'left':
      return { x: 0, y: height / 2 }
    case 'right':
      return { x: width, y: height / 2 }
    case 'top':
      return { x: width / 2, y: 0 }
    default:
      return { x: width / 2, y: height }
  }
}

/** Bore of the pipe for a diameter: the part the liquid and the animation fill. */
export function pipeBore(diameter: number, render: PipeRenderStyle): number {
  return render === 'flat' ? Math.max(1, diameter - 2 * pipeOutline(diameter)) : diameter * 0.66
}

/** Outline width of a flat pipe. */
export function pipeOutline(diameter: number): number {
  return Math.max(1, Math.min(3, diameter * 0.08))
}

/**
 * Centerline of the pipe in the frame (pixels, origin top-left). Straight pipes and elbows are
 * one run from the inlet to the outlet; a tee or a cross has one run from the inlet to the
 * center and one from the center to every other side, so the flow splits at the junction.
 */
export function buildPipeGeometry(
  settings: Pick<PipeSettings, 'shape' | 'inlet' | 'bendRadius' | 'diameter' | 'render'>,
  width: number,
  height: number,
): PipeGeometry {
  const w = Math.max(1, width)
  const h = Math.max(1, height)
  const center = { x: w / 2, y: h / 2 }
  const sides = settings.shape.sides
  const inlet = sides.includes(settings.inlet) ? settings.inlet : sides[0]
  const outlets = sides.filter((side) => side !== inlet)
  const ports = sides.map((side) => ({ side, point: pipePort(side, w, h) }))
  const port = (side: PipeSide) => pipePort(side, w, h)
  const runs: PipeRun[] = []

  if (sides.length === 2 && OPPOSITE[inlet] === outlets[0]) {
    const from = port(inlet)
    const to = port(outlets[0])
    runs.push({ d: `M ${pt(from)} L ${pt(to)}`, length: distance(from, to) })
  } else if (sides.length === 2) {
    const from = port(inlet)
    const to = port(outlets[0])
    // Direction of travel into the corner and out of it.
    const d1 = { x: -DIRECTION[inlet].x, y: -DIRECTION[inlet].y }
    const d2 = DIRECTION[outlets[0]]
    const radius = Math.max(0, Math.min(settings.bendRadius, distance(from, center), distance(center, to)))
    if (radius < 0.5) {
      runs.push({
        d: `M ${pt(from)} L ${pt(center)} L ${pt(to)}`,
        length: distance(from, center) + distance(center, to),
      })
    } else {
      const start = { x: center.x - d1.x * radius, y: center.y - d1.y * radius }
      const end = { x: center.x + d2.x * radius, y: center.y + d2.y * radius }
      const sweep = d1.x * d2.y - d1.y * d2.x > 0 ? 1 : 0
      runs.push({
        d: `M ${pt(from)} L ${pt(start)} A ${round(radius)} ${round(radius)} 0 0 ${sweep} ${pt(end)} L ${pt(to)}`,
        length: distance(from, start) + (Math.PI * radius) / 2 + distance(end, to),
      })
    }
  } else {
    const from = port(inlet)
    runs.push({ d: `M ${pt(from)} L ${pt(center)}`, length: distance(from, center) })
    for (const side of outlets) {
      const to = port(side)
      runs.push({ d: `M ${pt(center)} L ${pt(to)}`, length: distance(center, to) })
    }
  }
  return {
    body: runs.map((run) => run.d).join(' '),
    runs: runs.filter((run) => run.length > 0.5),
    ports,
    bore: pipeBore(settings.diameter, settings.render),
  }
}

/** Seconds one mark needs to travel `length` pixels (a stopped flow never moves). */
export function flowDuration(length: number, speed: number): number {
  return speed > 0 ? Math.max(0.05, length / speed) : 0
}

/** Frame and config of a new flexible pipe of `shape`. */
export function pipeInsertDefaults(shape: PipeShape, overrides: WidgetConfig = {}) {
  const definition = pipeShapeOf(shape)
  return {
    size: { ...definition.size },
    config: {
      iconSet: 'pipe',
      [PIPE_KEYS.shape]: definition.id,
      [PIPE_KEYS.diameter]: PIPE_DEFAULTS.diameter,
      [PIPE_KEYS.color]: PIPE_DEFAULTS.color,
      [PIPE_KEYS.flowColor]: PIPE_DEFAULTS.flowColor,
      [PIPE_KEYS.animation]: PIPE_DEFAULTS.animation,
      [PIPE_KEYS.mode]: 'auto',
      ...overrides,
    } as WidgetConfig,
  }
}

/** Config when an existing pipe changes shape: the inlet is kept only if the new shape has it. */
export function replacePipeShape(config: WidgetConfig, shape: PipeShape): WidgetConfig {
  const definition = pipeShapeOf(shape)
  const next: WidgetConfig = { ...config, iconSet: 'pipe', [PIPE_KEYS.shape]: definition.id }
  if (!definition.sides.includes(config[PIPE_KEYS.inlet] as PipeSide)) delete next[PIPE_KEYS.inlet]
  return next
}

/**
 * At runtime, true when the flow depends on a condition that cannot be evaluated: the
 * `condition` mode without a binding, or a bound `flowing` tag without a usable reading.
 * The flow then stops instead of running on the design-time value.
 */
export function pipeConditionUnavailable(
  widget: DesignerWidget,
  snapshot?: TagValueSnapshot,
  boundValues?: Record<string, unknown>,
): boolean {
  const mode = widget.config[PIPE_KEYS.mode]
  if (mode === 'auto' || mode === 'off') return false
  const state = bindingDataState(widget, PIPE_KEYS.flowing, snapshot)
  if (state === 'unbound') return mode === 'condition'
  if (state !== 'good' && state !== 'uncertain') return true
  // A formula whose other tags have no value yet gives no result.
  const result = boundValues?.[PIPE_KEYS.flowing]
  return result === undefined || result === null
}

/** Run mode shown in the inspector; pipes saved before the setting are read from their binding. */
export function pipeFlowModeOf(widget: Pick<DesignerWidget, 'config' | 'bindings'>): PipeFlowMode {
  const saved = widget.config[PIPE_KEYS.mode]
  if (PIPE_FLOW_MODES.includes(saved as PipeFlowMode)) return saved as PipeFlowMode
  if ((widget.bindings ?? []).some((binding) => binding.property === PIPE_KEYS.flowing && binding.tagId))
    return 'condition'
  return widget.config[PIPE_KEYS.flowing] === false ? 'off' : 'auto'
}

/** Look and flow animation of a flexible pipe (ICON widget, `iconSet: 'pipe'`). */
