import type { CSSProperties } from 'react'
import { paintToCss } from '@/common/utils/color-paint.utils'
import type { WidgetConfig } from '../types'

/**
 * Text style of the TEXT widget and of every table cell (a table cell is a Text
 * widget inside the table). One set of defaults is used by the palette, the
 * inspector and the renderer, so what the inspector shows is what is drawn.
 */
export type TextAlign = 'left' | 'center' | 'right'
export type TextVerticalAlign = 'top' | 'middle' | 'bottom'

export interface TextStyle {
  fontFamily: string
  fontSize: number
  fontWeight: number
  italic: boolean
  underline: boolean
  strikethrough: boolean
  /** Unitless multiple of the font size. */
  lineHeight: number
  /** Pixels. */
  letterSpacing: number
  align: TextAlign
  verticalAlign: TextVerticalAlign
  wrap: boolean
  ellipsis: boolean
  shrinkToFit?: boolean
  /** Undefined: the theme text color. */
  color?: string
  background?: string
}

/** Config keys that make up a text style (stored on TEXT widgets and table cell overrides). */
export const TEXT_STYLE_KEYS = [
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'textDecoration',
  'underline',
  'strikethrough',
  'strike',
  'lineHeight',
  'letterSpacing',
  'align',
  'verticalAlign',
  'wrap',
  'textOverflow',
  'shrinkToFit',
  'color',
  'background',
] as const
export type TextStyleKey = (typeof TEXT_STYLE_KEYS)[number]

export const TEXT_STYLE_DEFAULTS = {
  fontFamily: '',
  fontSize: 16,
  fontWeight: 400,
  lineHeight: 1.2,
  letterSpacing: 0,
  align: 'center',
  verticalAlign: 'middle',
} as const satisfies Partial<TextStyle>

/** Legacy dark-theme default of the DB catalog; treated as "theme color" so old texts stay readable. */
const LEGACY_DEFAULT_TEXT_COLOR = '#f8fafc'

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

/** Resolved text style of a config; `fallback` holds container defaults (e.g. a table header). */
export function resolveTextStyle(config: WidgetConfig, fallback: Partial<TextStyle> = {}): TextStyle {
  const align =
    config.align === 'left' || config.align === 'right' || config.align === 'center' ? config.align : undefined
  const vertical =
    config.verticalAlign === 'top' || config.verticalAlign === 'bottom'
      ? config.verticalAlign
      : config.verticalAlign === 'middle' || config.verticalAlign === 'center'
        ? 'middle'
        : undefined
  const color =
    typeof config.color === 'string' && config.color !== LEGACY_DEFAULT_TEXT_COLOR ? config.color : undefined
  const shrinkToFit =
    config.textOverflow === 'shrink' || config.textOverflow === 'shrinkToFit' || config.shrinkToFit === true
  return {
    fontFamily:
      typeof config.fontFamily === 'string'
        ? config.fontFamily
        : (fallback.fontFamily ?? TEXT_STYLE_DEFAULTS.fontFamily),
    fontSize: finiteNumber(config.fontSize) ?? fallback.fontSize ?? TEXT_STYLE_DEFAULTS.fontSize,
    fontWeight: finiteNumber(config.fontWeight) ?? fallback.fontWeight ?? TEXT_STYLE_DEFAULTS.fontWeight,
    italic: config.fontStyle === 'italic' ? true : config.fontStyle === 'normal' ? false : (fallback.italic ?? false),
    underline:
      typeof config.textDecoration === 'string'
        ? config.textDecoration.includes('underline')
        : typeof config.underline === 'boolean'
          ? config.underline
          : (fallback.underline ?? false),
    strikethrough:
      typeof config.textDecoration === 'string'
        ? config.textDecoration.includes('line-through')
        : typeof config.strikethrough === 'boolean'
          ? config.strikethrough
          : typeof config.strike === 'boolean'
            ? config.strike
            : (fallback.strikethrough ?? false),
    lineHeight: finiteNumber(config.lineHeight) ?? fallback.lineHeight ?? TEXT_STYLE_DEFAULTS.lineHeight,
    letterSpacing: finiteNumber(config.letterSpacing) ?? fallback.letterSpacing ?? TEXT_STYLE_DEFAULTS.letterSpacing,
    align: align ?? fallback.align ?? TEXT_STYLE_DEFAULTS.align,
    verticalAlign: vertical ?? fallback.verticalAlign ?? TEXT_STYLE_DEFAULTS.verticalAlign,
    wrap: shrinkToFit ? false : typeof config.wrap === 'boolean' ? config.wrap : (fallback.wrap ?? true),
    ellipsis: shrinkToFit
      ? false
      : config.textOverflow === 'ellipsis'
        ? true
        : config.textOverflow === 'clip'
          ? false
          : (fallback.ellipsis ?? false),
    shrinkToFit: shrinkToFit || (fallback.shrinkToFit ?? false),
    color: color ?? fallback.color,
    background: typeof config.background === 'string' ? config.background : fallback.background,
  }
}

const JUSTIFY: Record<TextAlign, CSSProperties['justifyContent']> = {
  left: 'flex-start',
  center: 'center',
  right: 'flex-end',
}
const ITEMS: Record<TextVerticalAlign, CSSProperties['alignItems']> = {
  top: 'flex-start',
  middle: 'center',
  bottom: 'flex-end',
}

/** CSS of the text box (flex container filling its parent). */
export function textBoxStyle(style: TextStyle): CSSProperties {
  const decorations: string[] = []
  if (style.underline) decorations.push('underline')
  if (style.strikethrough) decorations.push('line-through')
  const textDecoration = decorations.length > 0 ? decorations.join(' ') : undefined
  return {
    ...paintToCss(style.background, 'background'),
    ...paintToCss(style.color, 'text'),
    fontFamily: style.fontFamily || undefined,
    fontSize: style.fontSize,
    fontWeight: style.fontWeight,
    fontStyle: style.italic ? 'italic' : undefined,
    textDecoration,
    lineHeight: style.lineHeight,
    letterSpacing: style.letterSpacing ? `${style.letterSpacing}px` : undefined,
    textAlign: style.align,
    display: 'flex',
    alignItems: ITEMS[style.verticalAlign],
    justifyContent: JUSTIFY[style.align],
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    whiteSpace: style.shrinkToFit ? 'nowrap' : style.wrap ? 'pre-wrap' : 'pre',
  }
}

/** Only the text style keys of `config` (used for table cell overrides). */
export function pickTextStyle(config: WidgetConfig): WidgetConfig {
  const result: WidgetConfig = {}
  for (const key of TEXT_STYLE_KEYS) if (config[key] !== undefined) result[key] = config[key]
  return result
}
