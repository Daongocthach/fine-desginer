import type { CSSProperties } from 'react'
import {
  isGradientPaint,
  mapPaintColors,
  paintFallbackColor,
  paintToCss,
} from '@/common/utils/color-paint.utils'
import type {
  BlendMode,
  BorderSides,
  ClipShape,
  ColorFilter,
  CornerRadii,
  EffectLayer,
  FillLayer,
  GradientStop,
  ImageFit,
  PatternFill,
  TextShadow,
} from '../types/frame-style.types'
import { widgetShadow } from './widget-values.utils'

/** One CSS background layer (a fill can paint several, e.g. crosshatch = two hatches). */
interface CssLayer {
  image: string
  size: string
  repeat: string
  position: string
  blend: BlendMode
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const num = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** A colour (or gradient's stops) faded to `opacity` (0..1); unchanged at 1. */
export function fadeColor(color: string, opacity: number | undefined): string {
  const pct = Math.round(clamp(num(opacity, 1), 0, 1) * 100)
  if (pct >= 100) return color
  return mapPaintColors(color, (solid) => `color-mix(in srgb, ${solid} ${pct}%, transparent)`)
}

function gradientStops(stops: unknown, opacity: number | undefined): string {
  const list = (Array.isArray(stops) ? stops : []).filter(
    (stop): stop is GradientStop => isObject(stop) && typeof stop.color === 'string',
  )
  if (list.length === 0) return 'transparent, transparent'
  if (list.length === 1) return `${fadeColor(list[0].color, opacity)}, ${fadeColor(list[0].color, opacity)}`
  return [...list]
    .sort((a, b) => num(a.position, 0) - num(b.position, 0))
    .map((stop) => `${fadeColor(stop.color, opacity)} ${clamp(num(stop.position, 0), 0, 100)}%`)
    .join(', ')
}

const IMAGE_FIT: Record<ImageFit, Pick<CssLayer, 'size' | 'repeat' | 'position'>> = {
  cover: { size: 'cover', repeat: 'no-repeat', position: 'center' },
  contain: { size: 'contain', repeat: 'no-repeat', position: 'center' },
  stretch: { size: '100% 100%', repeat: 'no-repeat', position: 'center' },
  tile: { size: 'auto', repeat: 'repeat', position: '0 0' },
  center: { size: 'auto', repeat: 'no-repeat', position: 'center' },
}

const FULL: Pick<CssLayer, 'size' | 'repeat' | 'position'> = { size: '100% 100%', repeat: 'no-repeat', position: '0 0' }

function lines(angle: number, color: string, thickness: number, spacing: number): string {
  return `repeating-linear-gradient(${angle}deg, ${color} 0 ${thickness}px, transparent ${thickness}px ${spacing}px)`
}

/** CSS layers of a pattern fill (hatching, stripes, grid, dots). */
export function patternImages(fill: PatternFill): Array<Pick<CssLayer, 'image' | 'size' | 'repeat' | 'position'>> {
  const color = fadeColor(typeof fill.color === 'string' ? fill.color : '#000000', fill.opacity)
  const spacing = Math.max(2, num(fill.spacing, 8))
  const thickness = clamp(num(fill.thickness, 1.5), 0.5, spacing)
  switch (fill.pattern) {
    case 'hatch':
      return [{ image: lines(45, color, thickness, spacing), ...FULL }]
    case 'hatch-reverse':
      return [{ image: lines(-45, color, thickness, spacing), ...FULL }]
    case 'crosshatch':
      return [
        { image: lines(45, color, thickness, spacing), ...FULL },
        { image: lines(-45, color, thickness, spacing), ...FULL },
      ]
    case 'stripes-h':
      return [{ image: lines(180, color, thickness, spacing), ...FULL }]
    case 'stripes-v':
      return [{ image: lines(90, color, thickness, spacing), ...FULL }]
    case 'grid':
      return [
        { image: lines(180, color, thickness, spacing), ...FULL },
        { image: lines(90, color, thickness, spacing), ...FULL },
      ]
    case 'dots':
      return [
        {
          image: `radial-gradient(circle, ${color} ${thickness}px, transparent ${thickness + 0.5}px)`,
          size: `${spacing}px ${spacing}px`,
          repeat: 'repeat',
          position: '0 0',
        },
      ]
    default:
      return []
  }
}

function cssUrl(src: string): string {
  return `url("${src.replace(/["\\\n\r]/g, (ch) => `\\${ch === '\n' ? 'a ' : ch === '\r' ? 'd ' : ch}`)}")`
}

/** CSS background layers of one fill layer (empty when hidden or invalid). */
export function fillCssLayers(fill: FillLayer): CssLayer[] {
  if (!isObject(fill) || fill.hidden) return []
  const blend: BlendMode = typeof fill.blendMode === 'string' ? fill.blendMode : 'normal'
  switch (fill.type) {
    case 'solid': {
      if (typeof fill.color !== 'string') return []
      const color = fadeColor(fill.color, fill.opacity)
      return [{ image: `linear-gradient(${color}, ${color})`, ...FULL, blend }]
    }
    case 'linear':
      return [
        {
          image: `linear-gradient(${num(fill.angle, 180)}deg, ${gradientStops(fill.stops, fill.opacity)})`,
          ...FULL,
          blend,
        },
      ]
    case 'radial': {
      const shape = fill.shape === 'circle' ? 'circle' : 'ellipse'
      const at = `${clamp(num(fill.centerX, 50), 0, 100)}% ${clamp(num(fill.centerY, 50), 0, 100)}%`
      return [
        { image: `radial-gradient(${shape} at ${at}, ${gradientStops(fill.stops, fill.opacity)})`, ...FULL, blend },
      ]
    }
    case 'image': {
      if (typeof fill.src !== 'string' || fill.src.trim() === '') return []
      const fit = IMAGE_FIT[fill.fit ?? 'cover'] ?? IMAGE_FIT.cover
      // CSS has no per-layer opacity for images: `opacity` is ignored here (use the widget opacity).
      return [{ image: cssUrl(fill.src.trim()), ...fit, blend }]
    }
    case 'pattern':
      return patternImages(fill).map((layer) => ({ ...layer, blend }))
    default:
      return []
  }
}

/** `background-*` properties of `config.fills` over the solid `config.background` colour. */
export function fillsStyle(fills: unknown, background: unknown): CSSProperties {
  const color = typeof background === 'string' ? background : undefined
  const layers = (Array.isArray(fills) ? (fills as FillLayer[]) : []).flatMap(fillCssLayers)
  if (layers.length === 0) return { background: color }
  // Older configs keep a CSS gradient/image in `background`: paint it as the bottom image layer.
  if (color !== undefined && /\b(gradient|url|image-set)\(/i.test(color)) {
    layers.push({ image: color, ...FULL, blend: 'normal' })
  }
  return {
    backgroundColor: color !== undefined && layers[layers.length - 1].image === color ? undefined : color,
    backgroundImage: layers.map((layer) => layer.image).join(', '),
    backgroundSize: layers.map((layer) => layer.size).join(', '),
    backgroundRepeat: layers.map((layer) => layer.repeat).join(', '),
    backgroundPosition: layers.map((layer) => layer.position).join(', '),
    backgroundBlendMode: layers.some((layer) => layer.blend !== 'normal')
      ? layers.map((layer) => layer.blend).join(', ')
      : undefined,
  }
}

/** `box-shadow`, `filter: blur()` and `backdrop-filter` of `config.effects` (+ the `shadowSize` preset). */
export function effectsStyle(effects: unknown, shadowSize: unknown) {
  const list = (Array.isArray(effects) ? (effects as EffectLayer[]) : []).filter(
    (effect) => isObject(effect) && !effect.hidden,
  )
  const shadows: string[] = []
  let layerBlur = 0
  let backdropBlur = 0
  for (const effect of list) {
    if (effect.type === 'drop-shadow' || effect.type === 'inner-shadow') {
      const color =
        typeof effect.color === 'string'
          ? paintFallbackColor(effect.color, 'rgba(0, 0, 0, 0.25)')
          : 'rgba(0, 0, 0, 0.25)'
      const parts = `${num(effect.x, 0)}px ${num(effect.y, 0)}px ${Math.max(0, num(effect.blur, 0))}px ${num(effect.spread, 0)}px ${color}`
      shadows.push(effect.type === 'inner-shadow' ? `inset ${parts}` : parts)
    } else if (effect.type === 'layer-blur') {
      layerBlur += Math.max(0, num(effect.radius, 0))
    } else if (effect.type === 'backdrop-blur') {
      backdropBlur += Math.max(0, num(effect.radius, 0))
    }
  }
  const preset = widgetShadow(shadowSize)
  if (preset) shadows.push(preset)
  return {
    boxShadow: shadows.length > 0 ? shadows.join(', ') : undefined,
    layerBlur,
    backdropFilter: backdropBlur > 0 ? `blur(${backdropBlur}px)` : undefined,
  }
}

/** CSS `filter` of `config.filter` plus a layer blur in px; undefined when neutral. */
export function colorFilterCss(filter: unknown, layerBlur = 0): string | undefined {
  const parts: string[] = []
  if (isObject(filter)) {
    const f = filter as ColorFilter
    const pct = (key: keyof ColorFilter, fn: string, neutral: number, max: number) => {
      const value = f[key]
      if (typeof value === 'number' && Number.isFinite(value) && value !== neutral)
        parts.push(`${fn}(${clamp(value, 0, max)}%)`)
    }
    pct('grayscale', 'grayscale', 0, 100)
    pct('brightness', 'brightness', 100, 300)
    pct('contrast', 'contrast', 100, 300)
    pct('saturate', 'saturate', 100, 300)
    pct('invert', 'invert', 0, 100)
    pct('sepia', 'sepia', 0, 100)
    if (typeof f.hueRotate === 'number' && f.hueRotate !== 0) parts.push(`hue-rotate(${clamp(f.hueRotate, -360, 360)}deg)`)
  }
  if (layerBlur > 0) parts.push(`blur(${layerBlur}px)`)
  return parts.length > 0 ? parts.join(' ') : undefined
}

/** `border-radius` from `radiusCorners` (wins) or `radius`. */
export function radiusCss(radius: unknown, corners: unknown): string | number | undefined {
  if (Array.isArray(corners) && corners.length === 4 && corners.every((c) => typeof c === 'number')) {
    return (corners as CornerRadii).map((c) => `${Math.max(0, c)}px`).join(' ')
  }
  return typeof radius === 'number' ? radius : undefined
}

/** `border-width` with only the sides of `borderSides` drawn. */
export function borderWidthCss(width: number | undefined, sides: unknown): string | number | undefined {
  if (width === undefined || !isObject(sides)) return width
  const s = sides as Partial<BorderSides>
  const side = (on: boolean | undefined) => `${on === false ? 0 : width}px`
  return `${side(s.top)} ${side(s.right)} ${side(s.bottom)} ${side(s.left)}`
}

export function textShadowCss(shadow: unknown): string | undefined {
  if (!isObject(shadow)) return undefined
  const s = shadow as Partial<TextShadow>
  if (typeof s.color !== 'string') return undefined
  return `${num(s.x, 0)}px ${num(s.y, 0)}px ${Math.max(0, num(s.blur, 0))}px ${paintFallbackColor(s.color)}`
}

const CLIP_PATHS: Record<Exclude<ClipShape, 'none'>, string> = {
  circle: 'circle(50% at 50% 50%)',
  ellipse: 'ellipse(50% 50% at 50% 50%)',
  hexagon: 'polygon(25% 0, 75% 0, 100% 50%, 75% 100%, 25% 100%, 0 50%)',
  diamond: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
  triangle: 'polygon(50% 0, 100% 100%, 0 100%)',
}

export function clipPathCss(shape: unknown): string | undefined {
  return typeof shape === 'string' && shape in CLIP_PATHS ? CLIP_PATHS[shape as keyof typeof CLIP_PATHS] : undefined
}

/**
 * Paint style of a widget frame from its config: fill + layers, border, radius, opacity, shadows,
 * blurs, colour filters, blend mode, clip shape and inherited text effects. One place for the designer,
 * preview and runtime, so they always look the same.
 */
export function widgetFrameStyle(config: Record<string, unknown>): CSSProperties {
  const borderColor = typeof config.borderColor === 'string' ? config.borderColor : undefined
  // A color without a width is 1px, as the inspector shows it (CSS would draw "medium", 3px).
  const width = config.strokeHidden
    ? 0
    : typeof config.borderWidth === 'number'
      ? config.borderWidth
      : borderColor !== undefined
        ? 1
        : undefined
  const effects = effectsStyle(config.effects, config.shadowSize)
  const radius = radiusCss(config.radius, config.radiusCorners)
  const fillStyles = fillsStyle(config.fills, config.background)
  const isGradientBorder = isGradientPaint(borderColor) && width !== 0
  let paintStyles: CSSProperties = { ...fillStyles, borderColor }
  if (isGradientBorder && borderColor) {
    const hasInnerLayers = Boolean(fillStyles.backgroundImage)
    const rawBg = typeof config.background === 'string' ? config.background.trim() : ''
    const hasOpaqueBg = Boolean(rawBg && rawBg.toLowerCase() !== 'transparent')
    const borderPaint = paintToCss(borderColor, 'border', {
      radius,
      innerBackground: hasOpaqueBg ? rawBg : 'transparent',
    })
    if (hasInnerLayers && borderPaint.background) {
      // Combine existing fill layers (padding-box) over the gradient border layer (border-box).
      const innerCount = String(fillStyles.backgroundImage).split(/,(?![^(]*\))/).length
      const clips = Array.from({ length: innerCount }, () => 'padding-box')
      paintStyles = {
        ...fillStyles,
        borderColor: 'transparent',
        backgroundImage: `${fillStyles.backgroundImage}, ${borderColor}`,
        backgroundSize: `${fillStyles.backgroundSize ?? '100% 100%'}, 100% 100%`,
        backgroundRepeat: `${fillStyles.backgroundRepeat ?? 'no-repeat'}, no-repeat`,
        backgroundPosition: `${fillStyles.backgroundPosition ?? '0 0'}, 0 0`,
        backgroundOrigin: [...clips, 'border-box'].join(', '),
        backgroundClip: [...clips, 'border-box'].join(', '),
      }
    } else if (borderPaint.background) {
      paintStyles = { ...fillStyles, ...borderPaint }
    } else {
      paintStyles = { ...fillStyles, ...borderPaint }
    }
  }
  return {
    ...paintStyles,
    borderStyle:
      typeof config.borderStyle === 'string' ? config.borderStyle : borderColor !== undefined ? 'solid' : undefined,
    borderWidth: borderWidthCss(width, config.borderSides),
    borderRadius: radius,
    opacity: typeof config.opacity === 'number' ? config.opacity : undefined,
    boxShadow: effects.boxShadow,
    filter: colorFilterCss(config.filter, effects.layerBlur),
    backdropFilter: effects.backdropFilter,
    WebkitBackdropFilter: effects.backdropFilter,
    mixBlendMode:
      typeof config.blendMode === 'string' && config.blendMode !== 'normal'
        ? (config.blendMode as CSSProperties['mixBlendMode'])
        : undefined,
    clipPath: clipPathCss(config.clipShape),
    // Inherited by the text inside the widget.
    textShadow: textShadowCss(config.textShadow),
    textTransform:
      typeof config.textTransform === 'string' && config.textTransform !== 'none'
        ? (config.textTransform as CSSProperties['textTransform'])
        : undefined,
  }
}
