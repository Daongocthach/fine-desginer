import type { WidgetConfig } from '@/features/widgets/types'
import type {
  AutoLayoutAlign,
  AutoLayoutConfig,
  AutoLayoutJustify,
  AutoLayoutPadding,
  LayoutAnchorX,
  LayoutAnchorY,
  LayoutItemConfig,
  LayoutSizeMode,
} from '../types/auto-layout.types'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export type Axis = 'width' | 'height'

const ALIGNS = new Set<AutoLayoutAlign>(['start', 'center', 'end', 'stretch'])
const JUSTIFIES = new Set<AutoLayoutJustify>(['start', 'center', 'end', 'between'])
const ANCHORS_X = new Set<LayoutAnchorX>(['left', 'center', 'right', 'stretch'])
const ANCHORS_Y = new Set<LayoutAnchorY>(['top', 'center', 'bottom', 'stretch'])

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function nonNegative(value: unknown): number | undefined {
  const number = finiteNumber(value)
  return number === undefined ? undefined : Math.max(0, number)
}

function sizeMode(value: unknown): LayoutSizeMode | undefined {
  return value === 'fixed' || value === 'fill' ? value : undefined
}

function trackList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const tracks = value.filter((track): track is string => typeof track === 'string' && parseTrack(track) !== null)
  return tracks.length ? tracks : undefined
}

/** `config.autoLayout` of a container, or null when it has none (or it is malformed). */
export function readAutoLayout(config: WidgetConfig | undefined): AutoLayoutConfig | null {
  const raw = config?.autoLayout
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const value = raw as Record<string, unknown>
  if (value.mode !== 'flex' && value.mode !== 'grid') return null
  const padding =
    value.padding && typeof value.padding === 'object' && !Array.isArray(value.padding)
      ? (value.padding as Partial<AutoLayoutPadding>)
      : nonNegative(value.padding)
  return {
    mode: value.mode,
    direction: value.direction === 'column' ? 'column' : 'row',
    gap: nonNegative(value.gap) ?? 0,
    padding: padding ?? 0,
    align: ALIGNS.has(value.align as AutoLayoutAlign) ? (value.align as AutoLayoutAlign) : 'start',
    justify: JUSTIFIES.has(value.justify as AutoLayoutJustify) ? (value.justify as AutoLayoutJustify) : 'start',
    wrap: value.wrap === true,
    columns: trackList(value.columns),
    rows: trackList(value.rows),
  }
}

/** `config.layoutItem` of a widget; unknown fields are dropped. */
export function readLayoutItem(config: WidgetConfig | undefined): LayoutItemConfig {
  const raw = config?.layoutItem
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const value = raw as Record<string, unknown>
  const item: LayoutItemConfig = {}
  const width = sizeMode(value.width)
  const height = sizeMode(value.height)
  if (width) item.width = width
  if (height) item.height = height
  for (const key of ['grow', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight'] as const) {
    const number = nonNegative(value[key])
    if (number !== undefined) item[key] = number
  }
  for (const key of ['columnSpan', 'rowSpan'] as const) {
    const number = finiteNumber(value[key])
    if (number !== undefined && number >= 1) item[key] = Math.floor(number)
  }
  if (ANCHORS_X.has(value.anchorX as LayoutAnchorX)) item.anchorX = value.anchorX as LayoutAnchorX
  if (ANCHORS_Y.has(value.anchorY as LayoutAnchorY)) item.anchorY = value.anchorY as LayoutAnchorY
  return item
}

export function resolvePadding(padding: AutoLayoutConfig['padding']): AutoLayoutPadding {
  if (typeof padding === 'number') return { top: padding, right: padding, bottom: padding, left: padding }
  return {
    top: nonNegative(padding?.top) ?? 0,
    right: nonNegative(padding?.right) ?? 0,
    bottom: nonNegative(padding?.bottom) ?? 0,
    left: nonNegative(padding?.left) ?? 0,
  }
}

/** `1fr`, `2.5fr`, `240px` or a bare number of px; null for anything else. */
export function parseTrack(track: string): { unit: 'fr' | 'px'; value: number } | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(fr|px)?\s*$/i.exec(track)
  if (!match) return null
  const value = Number(match[1])
  if (!Number.isFinite(value)) return null
  return { unit: match[2]?.toLowerCase() === 'fr' ? 'fr' : 'px', value }
}

/** Space-separated track list typed by the user (`"1fr 1fr 240px"`); invalid tokens are dropped. */
export function parseTrackList(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((token) => token.trim().toLowerCase())
    .filter((token) => token && parseTrack(token))
    .map((token) => (/^\d+(\.\d+)?$/.test(token) ? `${token}px` : token))
}

/**
 * Size mode of `axis` for a widget inside `parent`: an explicit `layoutItem`
 * value wins; otherwise grid cells fill, a flex `stretch` fills the cross
 * axis, and everything else keeps its size.
 */
export function effectiveSizeMode(
  item: LayoutItemConfig,
  parentLayout: AutoLayoutConfig | null,
  axis: Axis,
): LayoutSizeMode {
  const explicit = item[axis]
  if (explicit) return explicit
  if (!parentLayout) return 'fixed'
  if (parentLayout.mode === 'grid') return 'fill'
  const crossAxis: Axis = parentLayout.direction === 'column' ? 'width' : 'height'
  return axis === crossAxis && parentLayout.align === 'stretch' ? 'fill' : 'fixed'
}
