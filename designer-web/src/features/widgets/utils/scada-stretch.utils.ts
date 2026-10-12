/**
 * Geometry of smart-resize SCADA pipes (see scada-stretch.constants.ts).
 *
 * Which value is the source of truth:
 * - the **length** is the long side of the widget frame (`width` of a horizontal pipe,
 *   `height` of a vertical one), so selection, snapping, undo and lock work as for any widget;
 * - the **thickness**, **connector size** and **outline width** are widget config
 *   (`pipeThickness`, `pipeCapSize`, `pipeOutlineWidth`) in widget pixels;
 * - the short side of the frame follows the thickness and connector size when they are edited
 *   in the Inspector (`pipeFrameForGeometry`); the renderer centers the pipe in the frame and
 *   never stretches it, so a frame that does not match only adds empty space.
 */
import {
  SCADA_STRETCH_SPECS,
  type ScadaStretchSegment,
  type ScadaStretchSpec,
} from '../constants/scada-stretch.constants'
import type { WidgetConfig } from '../types'

export const SCADA_RESIZE_MODES = ['keepRatio', 'free', 'stretch'] as const
/** `keepRatio`: corner handles keep the proportions; `free`: any size; `stretch`: only the length changes. */
export type ScadaResizeMode = (typeof SCADA_RESIZE_MODES)[number]

export const PIPE_THICKNESS_KEY = 'pipeThickness'
export const PIPE_CAP_SIZE_KEY = 'pipeCapSize'
export const PIPE_OUTLINE_WIDTH_KEY = 'pipeOutlineWidth'
export const RESIZE_MODE_KEY = 'scadaResizeMode'

export const PIPE_LIMITS = {
  thickness: { min: 2, max: 200 },
  capSize: { min: 4, max: 400 },
  outlineWidth: { min: 0.5, max: 6 },
} as const

export const DEFAULT_PIPE_OUTLINE_WIDTH = 1.5
/** Narrowest a stretch piece is drawn, so the fixed ends never touch each other. */
export const MIN_STRETCH_PIECE = 4

export interface ScadaPipeGeometry {
  thickness: number
  capSize: number
  outlineWidth: number
}

export function scadaStretchSpec(symbolId: unknown): ScadaStretchSpec | undefined {
  return typeof symbolId === 'string' ? SCADA_STRETCH_SPECS[symbolId] : undefined
}

/** Whether the drawing fills the whole frame like a rectangle (every mode but `keepRatio`). */
export function scadaFillsFrame(config: WidgetConfig): boolean {
  return scadaResizeModeOf(config) !== 'keepRatio'
}

export function scadaResizeModeOf(config: WidgetConfig): ScadaResizeMode | undefined {
  const mode = config[RESIZE_MODE_KEY]
  return SCADA_RESIZE_MODES.find((candidate) => candidate === mode)
}

/** True when the widget is a SCADA symbol drawn with smart resize (a supported symbol in `stretch` mode). */
export function isStretchSymbol(config: WidgetConfig): boolean {
  return (
    config.iconSet === 'scada' &&
    scadaResizeModeOf(config) === 'stretch' &&
    scadaStretchSpec(config.symbol) !== undefined
  )
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function numberInRange(value: unknown, min: number, max: number): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : undefined
}

/**
 * Thickness, connector size and outline width of a stretch widget. Missing values follow the
 * scale the symbol is drawn at in the current frame, so turning smart resize on keeps the look.
 */
export function resolvePipeGeometry(
  spec: ScadaStretchSpec,
  config: WidgetConfig,
  frame: { width: number; height: number },
  symbolSize: { width: number; height: number },
): ScadaPipeGeometry {
  const legacyScale = Math.max(
    0.01,
    Math.min(frame.width / Math.max(1, symbolSize.width), frame.height / Math.max(1, symbolSize.height)),
  )
  const thickness =
    numberInRange(config[PIPE_THICKNESS_KEY], PIPE_LIMITS.thickness.min, PIPE_LIMITS.thickness.max) ??
    clamp(spec.bodyThickness * legacyScale, PIPE_LIMITS.thickness.min, PIPE_LIMITS.thickness.max)
  const capSize =
    numberInRange(config[PIPE_CAP_SIZE_KEY], PIPE_LIMITS.capSize.min, PIPE_LIMITS.capSize.max) ??
    clamp(spec.endSize * (thickness / spec.bodyThickness), PIPE_LIMITS.capSize.min, PIPE_LIMITS.capSize.max)
  const outlineWidth =
    numberInRange(config[PIPE_OUTLINE_WIDTH_KEY], PIPE_LIMITS.outlineWidth.min, PIPE_LIMITS.outlineWidth.max) ??
    DEFAULT_PIPE_OUTLINE_WIDTH
  return { thickness, capSize, outlineWidth }
}

export interface PlannedSegment {
  segment: ScadaStretchSegment
  flexible: boolean
  /** Length along the axis in px; 0 for flexible pieces. */
  length: number
  /** Share of the free length a flexible piece takes (its native length), so a torn pipe breaks where it was drawn. */
  grow: number
  /** Size across the pipe in px. */
  cross: number
}

export interface ScadaStretchPlan {
  items: PlannedSegment[]
  /** Shortest length that keeps the fixed pieces apart. */
  minLength: number
  /** Largest size across the pipe. */
  crossSize: number
}

/** Pixel size of each piece: the fixed pieces by thickness / connector size, the stretch pieces share what is left. */
export function planScadaStretch(spec: ScadaStretchSpec, geometry: ScadaPipeGeometry): ScadaStretchPlan {
  const bodyScale = geometry.thickness / spec.bodyThickness
  const endScale = geometry.capSize / spec.endSize
  let fixed = 0
  let flexibleCount = 0
  let crossSize = 0
  const items = spec.segments.map((segment): PlannedSegment => {
    const scale = segment.kind === 'end' ? endScale : bodyScale
    const cross = (segment.cross[1] - segment.cross[0]) * scale
    crossSize = Math.max(crossSize, cross)
    if (segment.kind === 'stretch') {
      flexibleCount += 1
      return { segment, flexible: true, length: 0, grow: segment.to - segment.from, cross }
    }
    const length = (segment.to - segment.from) * scale
    fixed += length
    return { segment, flexible: false, length, grow: 0, cross }
  })
  return { items, minLength: Math.ceil(fixed + flexibleCount * MIN_STRETCH_PIECE), crossSize }
}

export function pipeAxisKey(spec: ScadaStretchSpec): 'width' | 'height' {
  return spec.orientation === 'horizontal' ? 'width' : 'height'
}

/** Length of the pipe: the long side of its frame. */
export function pipeLength(spec: ScadaStretchSpec, frame: { width: number; height: number }): number {
  return frame[pipeAxisKey(spec)]
}

/**
 * Frame for new thickness/connector values: the short side follows the plan and the pipe
 * keeps its center. The length is not touched.
 */
export function pipeFrameForGeometry(
  spec: ScadaStretchSpec,
  geometry: ScadaPipeGeometry,
  frame: { x: number; y: number; width: number; height: number },
): { x: number; y: number; width: number; height: number } {
  const cross = Math.max(1, Math.round(planScadaStretch(spec, geometry).crossSize))
  if (spec.orientation === 'horizontal') {
    return { ...frame, y: Math.round((frame.y + (frame.height - cross) / 2) * 10) / 10, height: cross }
  }
  return { ...frame, x: Math.round((frame.x + (frame.width - cross) / 2) * 10) / 10, width: cross }
}

/** Resize handles of the long axis; the others do nothing for a stretch pipe and are hidden. */
export function stretchResizeHandles(spec: ScadaStretchSpec): ReadonlyArray<'e' | 'w' | 'n' | 's'> {
  return spec.orientation === 'horizontal' ? ['w', 'e'] : ['n', 's']
}
