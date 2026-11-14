/**
 * Look of a widget frame beyond the single fill colour: paint layers (gradient, image, pattern),
 * effects (shadows, blur), per-corner radius, per-side border, text glow, colour filters.
 * Every key is optional and painted by `widgetFrameStyle` (designer, preview and runtime alike).
 */

export interface GradientStop {
  color: string
  /** Position along the gradient, 0..100 (%). */
  position: number
}

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity'

export type PatternKind = 'hatch' | 'hatch-reverse' | 'crosshatch' | 'stripes-h' | 'stripes-v' | 'grid' | 'dots'

export type ImageFit = 'cover' | 'contain' | 'stretch' | 'tile' | 'center'

interface FillBase {
  /** Kept in the list but not painted. */
  hidden?: boolean
  /** Layer opacity, 0..1 (default 1). Applied to the layer's colours. */
  opacity?: number
  /** How this layer mixes with the layers under it (default normal). */
  blendMode?: BlendMode
}

export interface SolidFill extends FillBase {
  type: 'solid'
  color: string
}

export interface LinearGradientFill extends FillBase {
  type: 'linear'
  /** CSS angle in degrees (0 = bottom→top, 90 = left→right, 180 = top→bottom). */
  angle: number
  stops: GradientStop[]
}

export interface RadialGradientFill extends FillBase {
  type: 'radial'
  shape?: 'circle' | 'ellipse'
  /** Centre in % of the frame (default 50/50). */
  centerX?: number
  centerY?: number
  stops: GradientStop[]
}

export interface ImageFill extends FillBase {
  type: 'image'
  src: string
  fit?: ImageFit
}

export interface PatternFill extends FillBase {
  type: 'pattern'
  pattern: PatternKind
  color: string
  /** Distance between lines/dots in px (default 8). */
  spacing?: number
  /** Line width / dot radius in px (default 1.5). */
  thickness?: number
}

export type FillLayer = SolidFill | LinearGradientFill | RadialGradientFill | ImageFill | PatternFill
export type FillType = FillLayer['type']

export interface ShadowEffect {
  type: 'drop-shadow' | 'inner-shadow'
  hidden?: boolean
  x: number
  y: number
  blur: number
  spread: number
  color: string
}

export interface BlurEffect {
  /** `layer-blur` blurs the widget itself; `backdrop-blur` blurs what is behind it (frosted glass). */
  type: 'layer-blur' | 'backdrop-blur'
  hidden?: boolean
  radius: number
}

export type EffectLayer = ShadowEffect | BlurEffect
export type EffectType = EffectLayer['type']

/** [top-left, top-right, bottom-right, bottom-left] in px. */
export type CornerRadii = [number, number, number, number]

/** Which sides draw the border (unset = all four). */
export interface BorderSides {
  top: boolean
  right: boolean
  bottom: boolean
  left: boolean
}

export interface TextShadow {
  x: number
  y: number
  blur: number
  color: string
}

export type TextTransform = 'none' | 'uppercase' | 'lowercase' | 'capitalize'

/** CSS colour filters of the whole widget. Unset = neutral. */
export interface ColorFilter {
  /** 0..100 %. */
  grayscale?: number
  /** 0..200 % (100 neutral). */
  brightness?: number
  /** 0..200 % (100 neutral). */
  contrast?: number
  /** 0..200 % (100 neutral). */
  saturate?: number
  /** Degrees, -180..180. */
  hueRotate?: number
  /** 0..100 %. */
  invert?: number
  /** 0..100 %. */
  sepia?: number
}

export type ClipShape = 'none' | 'circle' | 'ellipse' | 'hexagon' | 'diamond' | 'triangle'

/** Frame style keys as they appear in `widget.config`. */
export interface FrameStyleConfig {
  /** Paint layers, top first, drawn over `background` (which stays the bottom solid colour). */
  fills?: FillLayer[]
  /** Shadows and blurs. `shadowSize` presets still apply, drawn under these shadows. */
  effects?: EffectLayer[]
  /** Per-corner radius; wins over `radius` when set. */
  radiusCorners?: CornerRadii
  borderSides?: BorderSides
  textShadow?: TextShadow
  textTransform?: TextTransform
  filter?: ColorFilter
  /** How the whole widget mixes with what is under it on the screen. */
  blendMode?: BlendMode
  /** Clips the widget to a shape (mask). */
  clipShape?: ClipShape
}

export const BLEND_MODES: readonly BlendMode[] = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
]

export const FILL_TYPES: readonly FillType[] = ['solid', 'linear', 'radial', 'image', 'pattern']
export const PATTERN_KINDS: readonly PatternKind[] = [
  'hatch',
  'hatch-reverse',
  'crosshatch',
  'stripes-h',
  'stripes-v',
  'grid',
  'dots',
]
export const IMAGE_FITS: readonly ImageFit[] = ['cover', 'contain', 'stretch', 'tile', 'center']
export const EFFECT_TYPES: readonly EffectType[] = ['drop-shadow', 'inner-shadow', 'layer-blur', 'backdrop-blur']
export const TEXT_TRANSFORMS: readonly TextTransform[] = ['none', 'uppercase', 'lowercase', 'capitalize']
export const CLIP_SHAPES: readonly ClipShape[] = ['none', 'circle', 'ellipse', 'hexagon', 'diamond', 'triangle']
