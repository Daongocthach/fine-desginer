import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import type { LayoutItemConfig } from '../types/auto-layout.types'
import { contentRect, flexLayout, gridLayout, readingOrder, roundRect } from './auto-layout-arrange.utils'
import { effectiveSizeMode, readAutoLayout, readLayoutItem, type Rect } from './auto-layout-read.utils'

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

export {
  readAutoLayout,
  readLayoutItem,
  resolvePadding,
  parseTrack,
  parseTrackList,
  effectiveSizeMode,
} from './auto-layout-read.utils'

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
    const flowKids = layout ? kids : []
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
