import type { DesignerWidget } from '@/features/widgets/types'
import type { AutoLayoutConfig } from '../types/auto-layout.types'
import {
  effectiveSizeMode,
  parseTrack,
  readLayoutItem,
  resolvePadding,
  type Axis,
  type Rect,
} from './auto-layout-read.utils'

function clamp(value: number, min: number | undefined, max: number | undefined): number {
  let result = value
  if (max !== undefined) result = Math.min(result, max)
  if (min !== undefined) result = Math.max(result, min)
  return Math.max(0, result)
}

export function contentRect(rect: Rect, layout: AutoLayoutConfig): Rect {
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
export function readingOrder(
  items: DesignerWidget[],
  layout: AutoLayoutConfig,
  index: Map<string, number>,
): DesignerWidget[] {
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

export function flexLayout(layout: AutoLayoutConfig, inner: Rect, items: DesignerWidget[]): Map<string, Rect> {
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

export function gridLayout(layout: AutoLayoutConfig, inner: Rect, items: DesignerWidget[]): Map<string, Rect> {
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
export function roundRect(rect: Rect): Rect {
  const x = Math.round(rect.x)
  const y = Math.round(rect.y)
  return {
    x,
    y,
    width: Math.max(1, Math.round(rect.x + rect.width) - x),
    height: Math.max(1, Math.round(rect.y + rect.height) - y),
  }
}
