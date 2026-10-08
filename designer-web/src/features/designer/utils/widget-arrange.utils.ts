import type { DesignerWidget, WidgetCreateInput } from '@/features/widgets/types'
import { createWidgetId } from '@/features/widgets/utils/widget-model.utils'
import type { DesignerChangeSet, WidgetBatchPatch } from '../stores/designer.reducer'
import { withDescendantIds } from '../stores/designer.reducer'
import { roundToTenth } from './precision.utils'

/**
 * Pure arrange operations of the designer (align, distribute, layer order,
 * group). Widget geometry is in screen pixels and absolute: a child's x/y is
 * relative to the screen, not to its parent, so moving a container moves its
 * descendants by the same offset.
 */

export type AlignMode = 'left' | 'hcenter' | 'right' | 'top' | 'vcenter' | 'bottom'
export type DistributeAxis = 'horizontal' | 'vertical'
export type MatchSizeMode = 'width' | 'height' | 'both'
export type LayerOrder = 'forward' | 'backward' | 'front' | 'back'

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export function boundsOf(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) return null
  const left = Math.min(...rects.map((rect) => rect.x))
  const top = Math.min(...rects.map((rect) => rect.y))
  const right = Math.max(...rects.map((rect) => rect.x + rect.width))
  const bottom = Math.max(...rects.map((rect) => rect.y + rect.height))
  return { x: left, y: top, width: right - left, height: bottom - top }
}

/**
 * Selected widgets that are not nested inside another selected widget. Arrange
 * operations act on these; their descendants follow them.
 */
export function topLevelSelection(widgets: readonly DesignerWidget[], ids: readonly string[]): DesignerWidget[] {
  const selected = new Set(ids)
  const byId = new Map(widgets.map((widget) => [widget.id, widget]))
  const hasSelectedAncestor = (widget: DesignerWidget) => {
    const seen = new Set<string>()
    let parentId = widget.parentWidgetId
    while (parentId && !seen.has(parentId)) {
      if (selected.has(parentId)) return true
      seen.add(parentId)
      parentId = byId.get(parentId)?.parentWidgetId ?? null
    }
    return false
  }
  return widgets.filter((widget) => selected.has(widget.id) && !hasSelectedAncestor(widget))
}

/**
 * Patches that move each widget of `moves` to its new position and shift its
 * descendants (that are not moved themselves) by the same offset. Locked
 * widgets stay where they are.
 */
export function movePatches(
  widgets: readonly DesignerWidget[],
  moves: ReadonlyMap<string, { x: number; y: number }>,
): WidgetBatchPatch[] {
  const byId = new Map(widgets.map((widget) => [widget.id, widget]))
  const offsets = new Map<string, { dx: number; dy: number }>()
  for (const [id, position] of moves) {
    const widget = byId.get(id)
    if (!widget || widget.locked) continue
    const dx = roundToTenth(roundToTenth(position.x) - widget.x)
    const dy = roundToTenth(roundToTenth(position.y) - widget.y)
    if (dx === 0 && dy === 0) continue
    for (const memberId of withDescendantIds(widgets, [id])) {
      if (memberId !== id && moves.has(memberId)) continue
      if (!offsets.has(memberId)) offsets.set(memberId, { dx, dy })
    }
  }
  const patches: WidgetBatchPatch[] = []
  for (const [id, { dx, dy }] of offsets) {
    const widget = byId.get(id)
    if (widget)
      patches.push({
        id,
        patch: { x: Math.max(0, roundToTenth(widget.x + dx)), y: Math.max(0, roundToTenth(widget.y + dy)) },
      })
  }
  return patches
}

/**
 * Aligns the selection. Two or more widgets align to their common bounds; a
 * single widget aligns to its parent, or to the screen when it has none.
 */
export function alignPatches(
  widgets: readonly DesignerWidget[],
  ids: readonly string[],
  mode: AlignMode,
  screen: { width: number; height: number } | null,
): WidgetBatchPatch[] {
  const members = topLevelSelection(widgets, ids).filter((widget) => !widget.locked)
  if (members.length === 0) return []
  let target: Rect | null
  if (members.length === 1) {
    const parent = members[0].parentWidgetId
      ? widgets.find((widget) => widget.id === members[0].parentWidgetId)
      : undefined
    target = parent ?? (screen ? { x: 0, y: 0, width: screen.width, height: screen.height } : null)
  } else {
    target = boundsOf(members)
  }
  if (!target) return []
  const moves = new Map<string, { x: number; y: number }>()
  for (const widget of members) {
    let { x, y } = widget
    if (mode === 'left') x = target.x
    if (mode === 'hcenter') x = target.x + (target.width - widget.width) / 2
    if (mode === 'right') x = target.x + target.width - widget.width
    if (mode === 'top') y = target.y
    if (mode === 'vcenter') y = target.y + (target.height - widget.height) / 2
    if (mode === 'bottom') y = target.y + target.height - widget.height
    moves.set(widget.id, { x, y })
  }
  return movePatches(widgets, moves)
}

/** Spaces three or more widgets so the gaps between them are equal; the outermost two stay put. */
export function distributePatches(
  widgets: readonly DesignerWidget[],
  ids: readonly string[],
  axis: DistributeAxis,
): WidgetBatchPatch[] {
  const members = topLevelSelection(widgets, ids).filter((widget) => !widget.locked)
  if (members.length < 3) return []
  const horizontal = axis === 'horizontal'
  const start = (widget: DesignerWidget) => (horizontal ? widget.x : widget.y)
  const size = (widget: DesignerWidget) => (horizontal ? widget.width : widget.height)
  const sorted = [...members].sort((left, right) => start(left) - start(right))
  const first = sorted[0]
  const last = sorted.reduce((current, widget) =>
    start(widget) + size(widget) > start(current) + size(current) ? widget : current,
  )
  const span = start(last) + size(last) - start(first)
  const occupied = sorted.reduce((sum, widget) => sum + size(widget), 0)
  const gap = (span - occupied) / (sorted.length - 1)
  const moves = new Map<string, { x: number; y: number }>()
  let cursor = start(first)
  for (const widget of sorted) {
    moves.set(widget.id, horizontal ? { x: cursor, y: widget.y } : { x: widget.x, y: cursor })
    cursor += size(widget) + gap
  }
  return movePatches(widgets, moves)
}

/** Gives every selected widget the size of the primary (first selected) widget. */
export function matchSizePatches(
  widgets: readonly DesignerWidget[],
  ids: readonly string[],
  mode: MatchSizeMode,
): WidgetBatchPatch[] {
  const reference = widgets.find((widget) => widget.id === ids[0])
  if (!reference || ids.length < 2) return []
  const selected = new Set(ids.slice(1))
  return widgets
    .filter((widget) => selected.has(widget.id) && !widget.locked)
    .map((widget) => ({
      id: widget.id,
      patch: {
        width: mode === 'height' ? widget.width : reference.width,
        height: mode === 'width' ? widget.height : reference.height,
      },
    }))
}

/**
 * New stacking order. Layers are renumbered 0..n-1 so one step forward or
 * backward always passes exactly one other widget.
 */
export function layerOrderPatches(
  widgets: readonly DesignerWidget[],
  ids: readonly string[],
  order: LayerOrder,
): WidgetBatchPatch[] {
  const selected = new Set(ids)
  if (selected.size === 0) return []
  const stack = [...widgets].sort((left, right) => left.zIndex - right.zIndex)
  let next: DesignerWidget[]
  if (order === 'front')
    next = [...stack.filter((w) => !selected.has(w.id)), ...stack.filter((w) => selected.has(w.id))]
  else if (order === 'back')
    next = [...stack.filter((w) => selected.has(w.id)), ...stack.filter((w) => !selected.has(w.id))]
  else {
    next = [...stack]
    if (order === 'forward') {
      for (let index = next.length - 2; index >= 0; index -= 1) {
        if (selected.has(next[index].id) && !selected.has(next[index + 1].id))
          [next[index], next[index + 1]] = [next[index + 1], next[index]]
      }
    } else {
      for (let index = 1; index < next.length; index += 1) {
        if (selected.has(next[index].id) && !selected.has(next[index - 1].id))
          [next[index], next[index - 1]] = [next[index - 1], next[index]]
      }
    }
  }
  return next.flatMap((widget, zIndex) => (widget.zIndex === zIndex ? [] : [{ id: widget.id, patch: { zIndex } }]))
}

/** Where a widget goes in the layer tree: in front of / behind a sibling, or front-most / back-most in a parent. */
export type LayerPlacement =
  | { parentWidgetId: string | null; above: string }
  | { parentWidgetId: string | null; below: string }
  | { parentWidgetId: string | null; edge: 'top' | 'bottom' }

/** Widgets bottom-most first; ties keep the document order. */
function stackOrder(widgets: readonly DesignerWidget[]): DesignerWidget[] {
  return widgets
    .map((widget, index) => ({ widget, index }))
    .sort((left, right) => left.widget.zIndex - right.widget.zIndex || left.index - right.index)
    .map(({ widget }) => widget)
}

/**
 * Moves a widget, together with everything nested inside it, to `placement`
 * in the layer tree (as the layers panel shows it). Widgets render flat, so
 * the moved block stays contiguous, lands above the whole subtree of the
 * sibling it passes and never below its parent; the relative order of every
 * other widget is kept. Layers are renumbered 0..n-1 like `layerOrderPatches`.
 * Returns no patches when the move is impossible (parent cycle, unknown ids)
 * or changes nothing.
 */
export function layerPlacementPatches(
  widgets: readonly DesignerWidget[],
  id: string,
  placement: LayerPlacement,
): WidgetBatchPatch[] {
  const widget = widgets.find((item) => item.id === id)
  if (!widget) return []
  const parentId = placement.parentWidgetId
  const block = withDescendantIds(widgets, [id])
  if (parentId !== null && (block.has(parentId) || !widgets.some((item) => item.id === parentId))) return []
  const stack = stackOrder(widgets)
  const rest = stack.filter((item) => !block.has(item.id))
  const moved = stack.filter((item) => block.has(item.id))
  const positionOf = new Map(rest.map((item, index) => [item.id, index]))
  const subtreePositions = (rootIds: readonly string[]) =>
    [...withDescendantIds(widgets, rootIds)].flatMap((memberId) => {
      const position = positionOf.get(memberId)
      return position === undefined ? [] : [position]
    })
  const parentPosition = parentId === null ? -1 : (positionOf.get(parentId) ?? -1)
  const siblingIds = rest.filter((item) => (item.parentWidgetId ?? null) === parentId).map((item) => item.id)

  let insertAt: number
  if ('above' in placement || 'below' in placement) {
    const targetId = 'above' in placement ? placement.above : placement.below
    if (!siblingIds.includes(targetId)) return []
    const positions = subtreePositions([targetId])
    insertAt = 'above' in placement ? Math.max(...positions) + 1 : Math.min(...positions)
  } else if (siblingIds.length > 0) {
    const positions = subtreePositions(siblingIds)
    insertAt = placement.edge === 'top' ? Math.max(...positions) + 1 : Math.min(...positions)
  } else {
    insertAt = parentId === null ? (placement.edge === 'top' ? rest.length : 0) : parentPosition + 1
  }
  insertAt = Math.max(insertAt, parentPosition + 1)

  const next = [...rest.slice(0, insertAt), ...moved, ...rest.slice(insertAt)]
  const parentChanged = (widget.parentWidgetId ?? null) !== parentId
  return next.flatMap((item, zIndex) => {
    const reparent = item.id === id && parentChanged
    if (item.zIndex === zIndex && !reparent) return []
    return [{ id: item.id, patch: reparent ? { zIndex, parentWidgetId: parentId } : { zIndex } }]
  })
}

/**
 * Patches of one layer-order step of a widget among its siblings (same
 * parent): `forward`/`backward` pass the next sibling, `front`/`back` go to
 * the ends. Empty when the widget is already there.
 */
export function siblingLayerOrderPatches(
  widgets: readonly DesignerWidget[],
  id: string,
  order: LayerOrder,
): WidgetBatchPatch[] {
  const widget = widgets.find((item) => item.id === id)
  if (!widget) return []
  const parentWidgetId = widget.parentWidgetId ?? null
  const siblings = stackOrder(widgets).filter((item) => (item.parentWidgetId ?? null) === parentWidgetId)
  const index = siblings.findIndex((item) => item.id === id)
  if (order === 'forward' || order === 'front') {
    if (index === siblings.length - 1) return []
    return layerPlacementPatches(
      widgets,
      id,
      order === 'forward' ? { parentWidgetId, above: siblings[index + 1].id } : { parentWidgetId, edge: 'top' },
    )
  }
  if (index === 0) return []
  return layerPlacementPatches(
    widgets,
    id,
    order === 'backward' ? { parentWidgetId, below: siblings[index - 1].id } : { parentWidgetId, edge: 'bottom' },
  )
}

/**
 * Wraps the selection in a new transparent GROUP that exactly encloses it.
 * The group joins the common parent of the selection (if all share one) and is
 * stacked right below its lowest member, so nothing changes visually.
 */
export function groupChanges(
  widgets: readonly DesignerWidget[],
  ids: readonly string[],
  screenId: string,
  name: string,
): DesignerChangeSet | null {
  const members = topLevelSelection(widgets, ids)
  if (members.length < 2 && !(members.length === 1 && !isContainer(members[0]))) return null
  const bounds = boundsOf(members)
  if (!bounds) return null
  const parentIds = new Set(members.map((widget) => widget.parentWidgetId ?? null))
  const parentWidgetId = parentIds.size === 1 ? [...parentIds][0] : null
  const groupId = createWidgetId()
  const lowestZ = Math.min(...members.map((widget) => widget.zIndex))
  const group: WidgetCreateInput = {
    id: groupId,
    screenId,
    type: 'GROUP',
    name,
    parentWidgetId,
    x: bounds.x,
    y: bounds.y,
    width: Math.max(1, bounds.width),
    height: Math.max(1, bounds.height),
    rotation: 0,
    zIndex: lowestZ,
    visible: true,
    config: { background: 'transparent', borderColor: 'transparent', borderWidth: 0, radius: 0, shadow: false },
  }
  const memberIds = new Set(members.map((widget) => widget.id))
  // Members (and everything above them) move one layer up to make room for the group.
  const patches: WidgetBatchPatch[] = widgets
    .filter((widget) => widget.zIndex >= lowestZ || memberIds.has(widget.id))
    .map((widget) => ({
      id: widget.id,
      patch: {
        zIndex: widget.zIndex + 1,
        ...(memberIds.has(widget.id) ? { parentWidgetId: groupId } : {}),
      },
    }))
  return { patches, add: [group], select: [groupId] }
}

/**
 * zIndex that stacks a widget above every widget on the screen. Widgets are
 * rendered flat, so a child must be above its parent (and its siblings) to be visible.
 */
export function topZIndex(widgets: readonly Pick<DesignerWidget, 'id' | 'zIndex'>[], exceptId?: string): number {
  let max = -1
  for (const widget of widgets) {
    if (widget.id === exceptId) continue
    if (Number.isFinite(widget.zIndex) && widget.zIndex > max) max = widget.zIndex
  }
  return max + 1
}

const CONTAINER_TYPES = new Set(['GROUP', 'FRAME', 'PANEL', 'CONTAINER', 'POPUP'])

export function isContainer(widget: Pick<DesignerWidget, 'type'>): boolean {
  return CONTAINER_TYPES.has(widget.type.toUpperCase())
}

/** Removes the selected GROUP widgets; their children move to the group's parent and stay selected. */
export function ungroupChanges(widgets: readonly DesignerWidget[], ids: readonly string[]): DesignerChangeSet | null {
  const groups = widgets.filter((widget) => ids.includes(widget.id) && widget.type.toUpperCase() === 'GROUP')
  if (groups.length === 0) return null
  const patches: WidgetBatchPatch[] = []
  const freed: string[] = []
  for (const group of groups) {
    for (const child of widgets) {
      if (child.parentWidgetId !== group.id) continue
      patches.push({ id: child.id, patch: { parentWidgetId: group.parentWidgetId ?? null } })
      freed.push(child.id)
    }
  }
  return { patches, remove: groups.map((group) => group.id), select: freed }
}

/**
 * Lock/unlock or show/hide the selection as a whole: if any selected widget is
 * unlocked, all get locked (else unlocked); if all are visible, all get hidden
 * (else shown).
 */
export function togglePatches(
  widgets: readonly DesignerWidget[],
  ids: readonly string[],
  field: 'locked' | 'visible',
): WidgetBatchPatch[] {
  const selected = widgets.filter((widget) => ids.includes(widget.id))
  if (selected.length === 0) return []
  const value =
    field === 'locked'
      ? selected.some((widget) => !widget.locked)
      : !selected.some((widget) => widget.visible === false)
  const nextValue = field === 'visible' ? !value : value
  return selected.map((widget) => ({ id: widget.id, patch: { [field]: nextValue } }))
}
