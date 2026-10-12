import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import { isPopupWidget } from '@/features/widgets/utils/widget-model.utils'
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

/**
 * Auto layout engine. Containers with `config.autoLayout` arrange their
 * children (flex rows/columns with wrap, or grids of `fr`/`px` tracks); widgets
 * with `config.layoutItem` `fill` outside an auto layout stretch over their
 * parent (or the screen). The result is plain absolute geometry, so it runs
 * after every document edit and nothing downstream needs to know about it.
 *
 * Children are ordered by their current position (reading order), so dragging
 * a child past a sibling reorders it, and a widget dropped into a container
 * lands where it was dropped.
 */

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

type Axis = 'width' | 'height'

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

function clamp(value: number, min: number | undefined, max: number | undefined): number {
  let result = value
  if (max !== undefined) result = Math.min(result, max)
  if (min !== undefined) result = Math.max(result, min)
  return Math.max(0, result)
}

function contentRect(rect: Rect, layout: AutoLayoutConfig): Rect {
  const padding = resolvePadding(layout.padding)
  return {
    x: rect.x + padding.left,
    y: rect.y + padding.top,
    width: Math.max(0, rect.width - padding.left - padding.right),
    height: Math.max(0, rect.height - padding.top - padding.bottom),
  }
}

function overlaps(startA: number, sizeA: number, startB: number, sizeB: number): boolean {
  return startA < startB + sizeB && startB < startA + sizeA
}

/**
 * Children in reading order of their current geometry: along the main axis,
 * and line by line (items sharing a band of the cross axis) when the layout
 * wraps or is a grid.
 */
function readingOrder(items: DesignerWidget[], layout: AutoLayoutConfig, index: Map<string, number>): DesignerWidget[] {
  const column = layout.mode === 'flex' && layout.direction === 'column'
  const lines = layout.mode === 'grid' || layout.wrap === true
  const tie = (a: DesignerWidget, b: DesignerWidget) => (index.get(a.id) ?? 0) - (index.get(b.id) ?? 0)
  return [...items].sort((a, b) => {
    if (!lines) {
      const delta = column ? a.y + a.height / 2 - (b.y + b.height / 2) : a.x + a.width / 2 - (b.x + b.width / 2)
      return delta || tie(a, b)
    }
    if (column) {
      if (!overlaps(a.x, a.width, b.x, b.width)) return a.x - b.x || tie(a, b)
      return a.y - b.y || a.x - b.x || tie(a, b)
    }
    if (!overlaps(a.y, a.height, b.y, b.height)) return a.y - b.y || tie(a, b)
    return a.x - b.x || a.y - b.y || tie(a, b)
  })
}

interface FlexEntry {
  widget: DesignerWidget
  basis: number
  grow: number
  fillMain: boolean
  minMain?: number
  maxMain?: number
  fillCross: boolean
  cross: number
  minCross?: number
  maxCross?: number
  size: number
}

/** Grows (free > 0) or shrinks (free < 0) the `fill` entries, honouring min/max. */
function distribute(entries: FlexEntry[], free: number) {
  let remaining = free
  const active = new Set(entries.filter((entry) => entry.fillMain && (free < 0 || entry.grow > 0)))
  while (active.size > 0 && Math.abs(remaining) > 0.01) {
    const growing = remaining > 0
    // Growing follows `grow`; shrinking takes from each entry in proportion to its size.
    const weights = new Map([...active].map((entry) => [entry, growing ? entry.grow : Math.max(entry.size, 1)]))
    const total = [...weights.values()].reduce((sum, weight) => sum + weight, 0)
    if (total <= 0) break
    let used = 0
    for (const [entry, weight] of weights) {
      const wanted = entry.size + (remaining * weight) / total
      const next = clamp(wanted, entry.minMain, entry.maxMain)
      // An entry stopped by its min/max (or by zero) takes no further share.
      if (Math.abs(next - wanted) > 0.001) active.delete(entry)
      used += next - entry.size
      entry.size = next
    }
    remaining -= used
    if (Math.abs(used) < 0.001) break
  }
}

function flexLayout(layout: AutoLayoutConfig, inner: Rect, items: DesignerWidget[]): Map<string, Rect> {
  const row = layout.direction !== 'column'
  const mainAxis: Axis = row ? 'width' : 'height'
  const crossAxis: Axis = row ? 'height' : 'width'
  const gap = layout.gap ?? 0
  const mainSize = inner[mainAxis]
  const crossSize = inner[crossAxis]
  const entries: FlexEntry[] = items.map((widget) => {
    const item = readLayoutItem(widget.config)
    const minMain = row ? item.minWidth : item.minHeight
    const maxMain = row ? item.maxWidth : item.maxHeight
    const minCross = row ? item.minHeight : item.minWidth
    const maxCross = row ? item.maxHeight : item.maxWidth
    const fillMain = effectiveSizeMode(item, layout, mainAxis) === 'fill'
    const basis = fillMain ? clamp(0, minMain, maxMain) : clamp(widget[mainAxis], minMain, maxMain)
    return {
      widget,
      basis,
      size: basis,
      grow: fillMain ? (item.grow ?? 1) : 0,
      fillMain,
      minMain,
      maxMain,
      fillCross: effectiveSizeMode(item, layout, crossAxis) === 'fill',
      cross: clamp(widget[crossAxis], minCross, maxCross),
      minCross,
      maxCross,
    }
  })

  const lines: FlexEntry[][] = []
  let line: FlexEntry[] = []
  let used = 0
  for (const entry of entries) {
    const needed = (line.length ? gap : 0) + entry.basis
    if (layout.wrap && line.length && used + needed > mainSize + 0.01) {
      lines.push(line)
      line = []
      used = 0
    }
    used += (line.length ? gap : 0) + entry.basis
    line.push(entry)
  }
  if (line.length) lines.push(line)

  // Cross size of each line: the whole content box without wrap; otherwise the
  // tallest fixed child, with the space left shared by lines that can stretch.
  const lineCross = lines.map((current) =>
    layout.wrap
      ? Math.max(0, ...current.map((entry) => (entry.fillCross ? (entry.minCross ?? 0) : entry.cross)))
      : crossSize,
  )
  if (layout.wrap) {
    const stretchable = lines.map((current) => current.some((entry) => entry.fillCross))
    const count = stretchable.filter(Boolean).length
    const extra = crossSize - lineCross.reduce((sum, size) => sum + size, 0) - gap * Math.max(0, lines.length - 1)
    if (count > 0 && extra > 0) lines.forEach((_, index) => stretchable[index] && (lineCross[index] += extra / count))
  }

  const result = new Map<string, Rect>()
  let crossOffset = 0
  lines.forEach((current, lineIndex) => {
    distribute(current, mainSize - current.reduce((sum, entry) => sum + entry.size, 0) - gap * (current.length - 1))
    const remaining = Math.max(
      0,
      mainSize - current.reduce((sum, entry) => sum + entry.size, 0) - gap * (current.length - 1),
    )
    let offset = 0
    let spacing = gap
    if (layout.justify === 'center') offset = remaining / 2
    else if (layout.justify === 'end') offset = remaining
    else if (layout.justify === 'between' && current.length > 1) spacing = gap + remaining / (current.length - 1)
    const crossLine = lineCross[lineIndex]
    for (const entry of current) {
      const cross = entry.fillCross ? clamp(crossLine, entry.minCross, entry.maxCross) : entry.cross
      const free = crossLine - cross
      const crossStart = layout.align === 'center' ? free / 2 : layout.align === 'end' ? free : 0
      const main = (row ? inner.x : inner.y) + offset
      const crossPosition = (row ? inner.y : inner.x) + crossOffset + crossStart
      result.set(
        entry.widget.id,
        row
          ? { x: main, y: crossPosition, width: entry.size, height: cross }
          : { x: crossPosition, y: main, width: cross, height: entry.size },
      )
      offset += entry.size + spacing
    }
    crossOffset += crossLine + gap
  })
  return result
}

/** Start and size of each track of `tracks` sharing `size` (fixed px first, then `fr`). */
function resolveTracks(tracks: string[], size: number, gap: number): Array<{ start: number; size: number }> {
  const parsed = tracks.map((track) => parseTrack(track) ?? { unit: 'fr' as const, value: 1 })
  const fixed = parsed.reduce((sum, track) => sum + (track.unit === 'px' ? track.value : 0), 0)
  const fractions = parsed.reduce((sum, track) => sum + (track.unit === 'fr' ? track.value : 0), 0)
  const free = Math.max(0, size - fixed - gap * Math.max(0, tracks.length - 1))
  let start = 0
  return parsed.map((track) => {
    const trackSize = track.unit === 'px' ? track.value : fractions > 0 ? (free * track.value) / fractions : 0
    const result = { start, size: trackSize }
    start += trackSize + gap
    return result
  })
}

function gridLayout(layout: AutoLayoutConfig, inner: Rect, items: DesignerWidget[]): Map<string, Rect> {
  const columns = layout.columns?.length ? layout.columns : ['1fr']
  const columnCount = columns.length
  const gap = layout.gap ?? 0
  const occupied = new Set<string>()
  const cells = items.map((widget) => {
    const item = readLayoutItem(widget.config)
    const columnSpan = Math.min(item.columnSpan ?? 1, columnCount)
    const rowSpan = Math.max(1, Math.min(item.rowSpan ?? 1, 48))
    for (let row = 0; ; row += 1) {
      for (let column = 0; column + columnSpan <= columnCount; column += 1) {
        let free = true
        for (let r = 0; r < rowSpan && free; r += 1)
          for (let c = 0; c < columnSpan && free; c += 1) if (occupied.has(`${row + r}:${column + c}`)) free = false
        if (!free) continue
        for (let r = 0; r < rowSpan; r += 1)
          for (let c = 0; c < columnSpan; c += 1) occupied.add(`${row + r}:${column + c}`)
        return { widget, item, row, column, rowSpan, columnSpan }
      }
    }
  })
  const rowCount = Math.max(1, ...cells.map((cell) => cell.row + cell.rowSpan))
  const rows = [...(layout.rows ?? [])]
  while (rows.length < rowCount) rows.push('1fr')
  const columnTracks = resolveTracks(columns, inner.width, gap)
  const rowTracks = resolveTracks(rows, inner.height, gap)

  const result = new Map<string, Rect>()
  for (const cell of cells) {
    const first = columnTracks[cell.column]
    const last = columnTracks[cell.column + cell.columnSpan - 1]
    const top = rowTracks[cell.row]
    const bottom = rowTracks[cell.row + cell.rowSpan - 1]
    const area = {
      x: inner.x + first.start,
      y: inner.y + top.start,
      width: last.start + last.size - first.start,
      height: bottom.start + bottom.size - top.start,
    }
    const place = (axis: Axis) => {
      const fill = effectiveSizeMode(cell.item, layout, axis) === 'fill'
      const min = axis === 'width' ? cell.item.minWidth : cell.item.minHeight
      const max = axis === 'width' ? cell.item.maxWidth : cell.item.maxHeight
      const size = fill ? clamp(area[axis], min, max) : Math.min(clamp(cell.widget[axis], min, max), area[axis])
      const free = area[axis] - size
      const start = layout.align === 'center' ? free / 2 : layout.align === 'end' ? free : 0
      return { start: (axis === 'width' ? area.x : area.y) + start, size }
    }
    const horizontal = place('width')
    const vertical = place('height')
    result.set(cell.widget.id, {
      x: horizontal.start,
      y: vertical.start,
      width: horizontal.size,
      height: vertical.size,
    })
  }
  return result
}

/** Integer geometry whose right/bottom edges are rounded too, so neighbours never overlap or gap. */
function roundRect(rect: Rect): Rect {
  const x = Math.round(rect.x)
  const y = Math.round(rect.y)
  return {
    x,
    y,
    width: Math.max(1, Math.round(rect.x + rect.width) - x),
    height: Math.max(1, Math.round(rect.y + rect.height) - y),
  }
}

type AnchorMode = 'start' | 'center' | 'end' | 'stretch'

/** One axis of an anchored widget: keep its distance to the anchored edge(s) of `ref` on `next`. */
function anchorAxis(
  start: number,
  size: number,
  ref: { start: number; size: number },
  next: { start: number; size: number },
  mode: AnchorMode,
): { start: number; size: number } {
  if (mode === 'end') return { start: next.start + next.size - (ref.start + ref.size - start), size }
  if (mode === 'center') return { start: next.start + next.size / 2 + (start - ref.start - ref.size / 2), size }
  if (mode === 'stretch')
    return { start: next.start + (start - ref.start), size: Math.max(1, size + next.size - ref.size) }
  return { start: next.start + (start - ref.start), size }
}

const ANCHOR_MODE: Record<string, AnchorMode> = {
  left: 'start',
  top: 'start',
  center: 'center',
  right: 'end',
  bottom: 'end',
  stretch: 'stretch',
}

function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

function hasLayoutConfig(widget: DesignerWidget): boolean {
  return Boolean(widget.config?.autoLayout || widget.config?.layoutItem)
}

/**
 * Applies auto layout to every container of `widgets`, top-down, and returns
 * the widgets with their computed geometry. Unchanged widgets keep their
 * identity; the array itself is returned when nothing moves.
 */
export function applyAutoLayout(
  widgets: DesignerWidget[],
  screen: { width: number; height: number } | null | undefined,
  /** Document before this edit; lets anchored widgets follow a parent the user resized by hand. */
  previous?: DesignerWidget[],
): DesignerWidget[] {
  if (!widgets.some(hasLayoutConfig)) return widgets
  const previousById = previous ? new Map(previous.map((widget) => [widget.id, widget])) : null
  const byId = new Map(widgets.map((widget) => [widget.id, widget]))
  const order = new Map(widgets.map((widget, index) => [widget.id, index]))
  const children = new Map<string | null, DesignerWidget[]>()
  for (const widget of widgets) {
    const parentId =
      widget.parentWidgetId && widget.parentWidgetId !== widget.id && byId.has(widget.parentWidgetId)
        ? widget.parentWidgetId
        : null
    const list = children.get(parentId)
    if (list) list.push(widget)
    else children.set(parentId, [widget])
  }

  const rects = new Map<string, Rect>()
  const visited = new Set<string>()

  const layoutChildren = (parent: DesignerWidget | null, before: Rect, after: Rect) => {
    const kids = children.get(parent?.id ?? null) ?? []
    if (kids.length === 0) return
    const layout = parent ? readAutoLayout(parent.config) : null
    const flowKids = layout ? kids.filter((kid) => !isPopupWidget(kid)) : []
    const computed = layout
      ? (layout.mode === 'grid' ? gridLayout : flexLayout)(
          layout,
          contentRect(after, layout),
          readingOrder(flowKids, layout, order),
        )
      : new Map<string, Rect>()
    const dx = after.x - before.x
    const dy = after.y - before.y
    for (const kid of kids) {
      if (visited.has(kid.id)) continue
      visited.add(kid.id)
      let rect = computed.get(kid.id)
      if (!rect) {
        // Free placement: follow the parent, or stretch over it on `fill` axes.
        const item = readLayoutItem(kid.config)
        rect = { x: kid.x + dx, y: kid.y + dy, width: kid.width, height: kid.height }
        const templateKey =
          kid.config?.layoutTemplateKey ??
          (kid.name === 'rightSidebar'
            ? 'rightSidebar'
            : kid.name === 'Sidebar' || kid.name === 'leftSidebar'
              ? 'leftSidebar'
              : undefined)
        if (templateKey === 'rightSidebar' && !parent) {
          rect = { ...rect, x: Math.max(0, after.x + after.width - rect.width) }
        } else if (templateKey === 'leftSidebar' && !parent) {
          rect = { ...rect, x: after.x }
        } else if (item.width === 'fill') {
          rect = { ...rect, x: after.x, width: after.width }
        }
        if (item.height === 'fill') {
          if (!parent && (templateKey === 'leftSidebar' || templateKey === 'rightSidebar') && kid.y > 0) {
            rect = { ...rect, y: kid.y, height: Math.max(0, after.height - kid.y) }
          } else {
            rect = { ...rect, y: after.y, height: after.height }
          }
        }
        if (parent && (item.anchorX || item.anchorY)) {
          // Anchored: measure against the parent's geometry before this edit when the
          // widget itself was not touched (the parent was resized), else against its input.
          const prevKid = previousById?.get(kid.id)
          const prevParent = previousById?.get(parent.id)
          const ref =
            prevKid && prevParent && prevKid.parentWidgetId === parent.id && sameRect(prevKid, kid)
              ? prevParent
              : before
          if (item.anchorX && item.width !== 'fill') {
            const axis = anchorAxis(
              kid.x,
              kid.width,
              { start: ref.x, size: ref.width },
              { start: after.x, size: after.width },
              ANCHOR_MODE[item.anchorX],
            )
            rect = { ...rect, x: axis.start, width: axis.size }
          }
          if (item.anchorY && item.height !== 'fill') {
            const axis = anchorAxis(
              kid.y,
              kid.height,
              { start: ref.y, size: ref.height },
              { start: after.y, size: after.height },
              ANCHOR_MODE[item.anchorY],
            )
            rect = { ...rect, y: axis.start, height: axis.size }
          }
        }
      }
      const rounded = roundRect(rect)
      rects.set(kid.id, rounded)
      layoutChildren(kid, { x: kid.x, y: kid.y, width: kid.width, height: kid.height }, rounded)
    }
  }

  const screenRect = { x: 0, y: 0, width: screen?.width ?? 1920, height: screen?.height ?? 1080 }
  layoutChildren(null, screenRect, screenRect)

  let changed = false
  const next = widgets.map((widget) => {
    const rect = rects.get(widget.id)
    if (
      !rect ||
      (rect.x === widget.x && rect.y === widget.y && rect.width === widget.width && rect.height === widget.height)
    )
      return widget
    changed = true
    return { ...widget, ...rect }
  })
  return changed ? next : widgets
}

/**
 * Config patch for a widget the user resized by hand: every axis that was
 * `fill` and changed becomes `fixed`, otherwise the layout would undo the
 * resize. Null when nothing needs to change.
 */
export function layoutItemPatchForResize(
  widget: DesignerWidget,
  parent: DesignerWidget | undefined,
  size: { width: number; height: number },
): WidgetConfig | null {
  const item = readLayoutItem(widget.config)
  const parentLayout = parent ? readAutoLayout(parent.config) : null
  const next: LayoutItemConfig = { ...item }
  let changed = false
  for (const axis of ['width', 'height'] as const) {
    if (Math.round(size[axis]) === Math.round(widget[axis])) continue
    if (effectiveSizeMode(item, parentLayout, axis) !== 'fill') continue
    next[axis] = 'fixed'
    changed = true
  }
  return changed ? { layoutItem: next } : null
}
