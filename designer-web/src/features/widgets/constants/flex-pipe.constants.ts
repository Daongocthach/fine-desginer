/**
 * Flexible pipes of the ICON widget (`iconSet: 'pipe'`).
 *
 * Unlike the bundled SCADA pipe drawings, these are drawn in code at the size of the widget
 * frame: the frame can be resized freely (any width and height) while the pipe keeps its
 * diameter, and the liquid inside can be animated. Every port sits in the middle of a side
 * of the frame, so pipes of the same frame height (or width) line up end to end.
 */
export type PipeSide = 'left' | 'right' | 'top' | 'bottom'

export type PipeShape = 'lr' | 'tb' | 'rb' | 'lb' | 'lt' | 'rt' | 'lrb' | 'lrt' | 'tbr' | 'tbl' | 'lrtb'

export type PipeShapeKind = 'straight' | 'elbow' | 'tee' | 'cross'

export interface PipeShapeDefinition {
  id: PipeShape
  kind: PipeShapeKind
  /** Connected sides; the first one is the default inlet. */
  sides: readonly PipeSide[]
  /** Frame inserted from the palette. */
  size: { width: number; height: number }
}

export const PIPE_SHAPES: readonly PipeShapeDefinition[] = [
  { id: 'lr', kind: 'straight', sides: ['left', 'right'], size: { width: 240, height: 32 } },
  { id: 'tb', kind: 'straight', sides: ['top', 'bottom'], size: { width: 32, height: 240 } },
  { id: 'rb', kind: 'elbow', sides: ['right', 'bottom'], size: { width: 96, height: 96 } },
  { id: 'lb', kind: 'elbow', sides: ['left', 'bottom'], size: { width: 96, height: 96 } },
  { id: 'lt', kind: 'elbow', sides: ['left', 'top'], size: { width: 96, height: 96 } },
  { id: 'rt', kind: 'elbow', sides: ['right', 'top'], size: { width: 96, height: 96 } },
  { id: 'lrb', kind: 'tee', sides: ['left', 'right', 'bottom'], size: { width: 160, height: 96 } },
  { id: 'lrt', kind: 'tee', sides: ['left', 'right', 'top'], size: { width: 160, height: 96 } },
  { id: 'tbr', kind: 'tee', sides: ['top', 'bottom', 'right'], size: { width: 96, height: 160 } },
  { id: 'tbl', kind: 'tee', sides: ['top', 'bottom', 'left'], size: { width: 96, height: 160 } },
  { id: 'lrtb', kind: 'cross', sides: ['left', 'right', 'top', 'bottom'], size: { width: 160, height: 160 } },
]

export const PIPE_SIDES: readonly PipeSide[] = ['left', 'right', 'top', 'bottom']

export type PipeRenderStyle = '3d' | 'flat'

export type PipeFlowAnimation = 'dash' | 'arrows' | 'bubbles' | 'shine' | 'none'

/**
 * When the flow runs: `auto` always (no tag needed), `condition` while the condition bound on
 * `flowing` is true, `off` never. Pipes saved before the setting behave as `condition` when
 * `flowing` is bound and as `auto` otherwise.
 */
export type PipeFlowMode = 'auto' | 'condition' | 'off'

export const PIPE_FLOW_MODES: readonly PipeFlowMode[] = ['auto', 'condition', 'off']

export const PIPE_FLOW_ANIMATIONS: readonly PipeFlowAnimation[] = ['dash', 'arrows', 'bubbles', 'shine', 'none']

/** Config keys of a flexible pipe (all optional; defaults in PIPE_DEFAULTS). */
export const PIPE_KEYS = {
  shape: 'pipeShape',
  diameter: 'pipeDiameter',
  bendRadius: 'pipeBendRadius',
  color: 'pipeColor',
  render: 'pipeRender',
  flanges: 'pipeFlanges',
  inlet: 'pipeInlet',
  mode: 'flowMode',
  flowing: 'flowing',
  /** Signed flow value (e.g. a flow meter): a negative value reverses the flow. */
  flowValue: 'flowValue',
  reverse: 'flowReverse',
  animation: 'flowAnimation',
  flowColor: 'flowColor',
  speed: 'flowSpeed',
  size: 'flowSize',
  spacing: 'flowSpacing',
  fluidFill: 'fluidFill',
} as const

export const PIPE_DEFAULTS = {
  shape: 'lr' as PipeShape,
  diameter: 24,
  color: '#94a3b8',
  render: '3d' as PipeRenderStyle,
  flowColor: '#0ea5e9',
  animation: 'dash' as PipeFlowAnimation,
  /** Pixels per second along the pipe. */
  speed: 60,
  /** Size of the moving marks, in percent of the bore. */
  size: 45,
  /** Distance between two marks, in multiples of the diameter. */
  spacing: 2,
}

export const PIPE_LIMITS = {
  diameter: { min: 4, max: 200 },
  bendRadius: { min: 0, max: 400 },
  speed: { min: 0, max: 1000 },
  size: { min: 10, max: 100 },
  spacing: { min: 0.5, max: 20 },
}
