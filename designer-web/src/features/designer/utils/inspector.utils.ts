import type { WidgetConfig } from '@/features/widgets/types'
import { splitColor } from '../components/inspector/color-value.utils'

export interface OptionItem {
  label: string
  value: string
}

/** Options as stored by SELECT / RADIO (`string | number | {label, value}`), normalized. */
export function readOptions(value: unknown): OptionItem[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((option) => {
    if (typeof option === 'string' || typeof option === 'number')
      return [{ label: String(option), value: String(option) }]
    if (!option || typeof option !== 'object') return []
    const record = option as Record<string, unknown>
    const normalized = String(record.value ?? record.label ?? '')
    return [{ label: typeof record.label === 'string' ? record.label : normalized, value: normalized }]
  })
}

/** One IMAGE state: the image shown while the bound `value` equals `value`. */
export interface ImageStateItem {
  value: string
  src: string
  alt: string
}

/** `config.states` of an IMAGE, normalized (values compared as text, like the renderer). */
export function readImageStates(value: unknown): ImageStateItem[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((state) => {
    if (!state || typeof state !== 'object') return []
    const record = state as Record<string, unknown>
    return [
      {
        value: String(record.value ?? ''),
        src: typeof record.src === 'string' ? record.src : '',
        alt: typeof record.alt === 'string' ? record.alt : '',
      },
    ]
  })
}

/** Static INPUT value after switching `inputType`: a number for number entry, text otherwise. */
export function inputValueFor(inputType: string, value: unknown): string | number | undefined {
  if (inputType === 'number') {
    const numeric = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN
    return typeof value === 'string' && value.trim() === '' ? undefined : Number.isFinite(numeric) ? numeric : undefined
  }
  return value === undefined || value === null ? '' : String(value)
}

export function configString(config: WidgetConfig, key: string, fallback = ''): string {
  const value = config[key]
  return typeof value === 'string' ? value : fallback
}

export function configNumber(config: WidgetConfig, key: string, fallback: number): number {
  const value = config[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function configBoolean(config: WidgetConfig, key: string, fallback: boolean): boolean {
  const value = config[key]
  return typeof value === 'boolean' ? value : fallback
}

/**
 * Main groups of the Design tab. `frame` is the collapsed style group of
 * widgets whose own style (e.g. typography of a text) comes first.
 */
export type DesignGroupKind = 'content' | 'layout' | 'style' | 'frame' | 'effects' | 'basic' | 'advanced'

/** Whether the widget frame has a visible fill, stroke, corner radius, paint layers or reduced opacity. */
export function hasFrameStyle(config: WidgetConfig): boolean {
  const background = config.background
  const visibleFill = typeof background === 'string' && background !== '' && splitColor(background).alpha > 0
  return (
    visibleFill ||
    hasItems(config.fills) ||
    hasItems(config.radiusCorners) ||
    hasItems(config.borderSides) ||
    configNumber(config, 'borderWidth', 0) > 0 ||
    configNumber(config, 'radius', 0) > 0 ||
    configNumber(config, 'opacity', 1) < 1
  )
}

/**
 * Whether the widget draws a drop shadow, an effect layer, a text shadow or a
 * colour filter / blend mode / clip shape (the effects group).
 */
export function hasShadowEffect(config: WidgetConfig): boolean {
  const value = config.shadowSize
  return (
    (typeof value === 'string' && value !== '' && value !== 'none') ||
    hasItems(config.effects) ||
    hasItems(config.textShadow) ||
    hasItems(config.filter) ||
    (typeof config.blendMode === 'string' && config.blendMode !== '' && config.blendMode !== 'normal') ||
    (typeof config.clipShape === 'string' && config.clipShape !== '' && config.clipShape !== 'none')
  )
}

/** A non-empty array, or a set object (e.g. a text shadow or colour filter). */
function hasItems(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0
  return value !== null && typeof value === 'object' && Object.keys(value).length > 0
}

/** Widget types with a contextual Design tab; other types keep the generic inspector. */
export const CONTEXTUAL_DESIGN_TYPES: ReadonlySet<string> = new Set([
  'PANEL',
  'GROUP',
  'FRAME',
  'CONTAINER',
  'TEXT',
  'ICON',
  'IMAGE',
  'BUTTON',
  'PUSH_BUTTON',
  'SWITCH',
  'INPUT',
  'SELECT',
  'RADIO',
  'CHECKBOX',
  'PROGRESS_BAR',
  'CHART',
  'REALTIME_TREND',
  'TAG_TABLE',
  'DATA_TABLE',
  'HTTP_TABLE',
  'DATETIME',
  'MODEL_3D',
  'SCREEN_CONTAINER',
  'NAV_MENU',
  'VIDEO',
  'REPEATER',
])
