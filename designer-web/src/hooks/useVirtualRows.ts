import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { RefCallback, UIEvent } from 'react'

export interface VirtualRow {
  index: number
  /** Offset of the row from the top of the list, in px. */
  top: number
  height: number
}

export interface VirtualRowsOptions {
  count: number
  /** Height of row `index` in px; must be stable for a given index. */
  rowHeight: (index: number) => number
  /** Extra rows rendered above and below the viewport. */
  overscan?: number
  /** Viewport height used before it can be measured (e.g. in tests). */
  fallbackHeight?: number
}

export interface VirtualRowsState {
  /** Attach to the scroll container (it must have a fixed height and `overflow-y: auto`). */
  scrollRef: RefCallback<HTMLElement>
  onScroll: (event: UIEvent<HTMLElement>) => void
  /** Height of the spacer that holds all rows. */
  totalHeight: number
  rows: VirtualRow[]
  /** Scrolls so that row `index` is visible. */
  scrollToIndex: (index: number) => void
  /** Current scroll offset of the list, in px (clamped to the list height). */
  offset: number
}

/** Index of the last row whose top offset is <= `offset` (binary search over prefix offsets). */
function rowAt(offsets: Float64Array, count: number, offset: number): number {
  let low = 0
  let high = count - 1
  while (low < high) {
    const mid = (low + high + 1) >> 1
    if (offsets[mid] <= offset) low = mid
    else high = mid - 1
  }
  return low
}

/**
 * Windowing for long lists with known row heights: only the rows in (and
 * near) the viewport are rendered, so 100k rows cost the same as 30.
 */
export function useVirtualRows({
  count,
  rowHeight,
  overscan = 8,
  fallbackHeight = 600,
}: VirtualRowsOptions): VirtualRowsState {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const elementRef = useRef<HTMLElement | null>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [viewport, setViewport] = useState(0)
  const frame = useRef(0)

  const scrollRef: RefCallback<HTMLElement> = useCallback((node) => {
    elementRef.current = node
    setElement(node)
  }, [])

  // offsets[i] = top of row i; offsets[count] = total height. O(count) once per list.
  const offsets = useMemo(() => {
    const result = new Float64Array(count + 1)
    for (let index = 0; index < count; index += 1) result[index + 1] = result[index] + rowHeight(index)
    return result
  }, [count, rowHeight])
  const totalHeight = offsets[count]

  useLayoutEffect(() => {
    if (!element) return
    if (typeof ResizeObserver === 'undefined') {
      const height = element.clientHeight
      const timer = setTimeout(() => setViewport(height), 0)
      return () => clearTimeout(timer)
    }
    const observer = new ResizeObserver(([entry]) => {
      setViewport(entry.contentRect.height)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])

  useLayoutEffect(() => () => cancelAnimationFrame(frame.current), [])

  const onScroll = useCallback((event: UIEvent<HTMLElement>) => {
    const target = event.currentTarget
    // One state update per frame, however many scroll events arrive.
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => setScrollTop(target.scrollTop))
  }, [])

  // A shorter list (filter, collapsed group) can leave the old offset past the end.
  const height = viewport || fallbackHeight
  const top = Math.max(0, Math.min(scrollTop, totalHeight - height))

  const rows = useMemo(() => {
    if (count === 0) return []
    const first = Math.max(0, rowAt(offsets, count, top) - overscan)
    const last = Math.min(count - 1, rowAt(offsets, count, top + height) + overscan)
    const visible: VirtualRow[] = []
    for (let index = first; index <= last; index += 1)
      visible.push({ index, top: offsets[index], height: offsets[index + 1] - offsets[index] })
    return visible
  }, [count, height, offsets, overscan, top])

  const scrollToIndex = useCallback(
    (index: number) => {
      const el = elementRef.current
      if (!el || index < 0 || index >= count) return
      const rowTop = offsets[index]
      const rowBottom = offsets[index + 1]
      if (rowTop < el.scrollTop) el.scrollTop = rowTop
      else if (rowBottom > el.scrollTop + el.clientHeight) el.scrollTop = rowBottom - el.clientHeight
      setScrollTop(el.scrollTop)
    },
    [count, offsets],
  )

  return { scrollRef, onScroll, totalHeight, rows, scrollToIndex, offset: top }
}
