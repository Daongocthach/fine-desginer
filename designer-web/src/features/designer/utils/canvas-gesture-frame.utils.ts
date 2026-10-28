import type { DesignerWidget } from '@/features/widgets/types'
import type { WidgetBatchPatch } from '../stores/designer.reducer'
import { layoutItemPatchForResize } from './auto-layout.utils'
import {
  clampToOwner,
  isContainerType,
  MIN_WIDGET_SIZE,
  NO_ALIGNMENT_GUIDES,
  NO_DISTANCE_GUIDES,
  resizeFromHandle,
  resizeKeepingRatio,
  type GesturePrep,
  type Interaction,
} from './canvas-gesture.utils'
import { snapValue } from './precision.utils'
import { calculateSmartResize, calculateSmartSnap, type AlignmentGuide, type DistanceGuide } from './smart-guides.utils'
import { topZIndex } from './widget-arrange.utils'

export interface GestureFrameContext {
  screen: { width: number; height: number } | null | undefined
  smartGuides: boolean
  snapToGrid: boolean
  gridSize: number
}

export interface GestureFrame {
  next: Interaction
  alignmentGuides: AlignmentGuide[]
  distanceGuides: DistanceGuide[]
}

const round1 = (value: number) => Math.round(value * 10) / 10

/** Geometry of a drag or resize after the pointer moved by (dx, dy) canvas pixels. */
export function computeGestureFrame(
  current: Interaction,
  prep: GesturePrep,
  dx: number,
  dy: number,
  { screen, smartGuides, snapToGrid, gridSize }: GestureFrameContext,
): GestureFrame {
  const snap = (value: number) => snapValue(value, snapToGrid, gridSize)
  let next: Interaction
  let alignmentGuides = NO_ALIGNMENT_GUIDES
  let distanceGuides = NO_DISTANCE_GUIDES
  if (current.kind === 'move') {
    const rawX = current.startX + dx
    const rawY = current.startY + dy
    if (smartGuides && screen) {
      const snapResult = calculateSmartSnap({
        dragged: { x: rawX, y: rawY, width: current.width, height: current.height },
        targets: prep.targets,
        canvasWidth: screen.width,
        canvasHeight: screen.height,
        snapToGrid,
        gridSize,
      })
      next = { ...current, x: snapResult.x, y: snapResult.y }
      alignmentGuides = snapResult.alignmentGuides
      distanceGuides = snapResult.distanceGuides
    } else {
      next = { ...current, x: snap(rawX), y: snap(rawY) }
    }
  } else if (current.aspectRatio) {
    next = resizeKeepingRatio(current, current.aspectRatio, dx, dy, snap)
  } else if (smartGuides && screen) {
    const resizeResult = calculateSmartResize({
      handle: current.resizeHandle ?? 'se',
      startX: current.startX,
      startY: current.startY,
      startWidth: current.startWidth,
      startHeight: current.startHeight,
      dx,
      dy,
      targets: prep.targets,
      canvasWidth: screen.width,
      canvasHeight: screen.height,
      snapToGrid,
      gridSize,
    })
    next = {
      ...current,
      x: resizeResult.x,
      y: resizeResult.y,
      width: resizeResult.width,
      height: resizeResult.height,
    }
    alignmentGuides = resizeResult.alignmentGuides
  } else {
    next = resizeFromHandle(current, dx, dy, snap)
  }

  next =
    current.kind === 'resize'
      ? constrainResize(current, next, prep, screen)
      : constrainMove(current, next, prep, screen)
  next.started = true
  next.prep = prep
  return { next, alignmentGuides, distanceGuides }
}

function constrainResize(
  current: Interaction,
  next: Interaction,
  prep: GesturePrep,
  screen: GestureFrameContext['screen'],
): Interaction {
  if (current.affected.length > 1) {
    if (screen) {
      const right = Math.min(next.x + next.width, screen.width)
      const bottom = Math.min(next.y + next.height, screen.height)
      next.x = Math.max(next.x, 0)
      next.y = Math.max(next.y, 0)
      next.width = round1(Math.max(MIN_WIDGET_SIZE, right - next.x))
      next.height = round1(Math.max(MIN_WIDGET_SIZE, bottom - next.y))
    }
    const scaleX = current.startWidth > 0 ? next.width / current.startWidth : 1
    const scaleY = current.startHeight > 0 ? next.height / current.startHeight : 1
    next.positions = Object.fromEntries(
      current.affected.map((item) => {
        const origW = item.width ?? MIN_WIDGET_SIZE
        const origH = item.height ?? MIN_WIDGET_SIZE
        const newW = round1(Math.max(MIN_WIDGET_SIZE, origW * scaleX))
        const newH = round1(Math.max(MIN_WIDGET_SIZE, origH * scaleY))
        const newX = round1(next.x + (item.x - current.startX) * scaleX)
        const newY = round1(next.y + (item.y - current.startY) * scaleY)
        return [item.id, { x: newX, y: newY, width: newW, height: newH }]
      }),
    )
    return next
  }

  const resized = prep.subject
  const parent = prep.parent
  if (parent) {
    const right = Math.min(next.x + next.width, parent.x + parent.width)
    const bottom = Math.min(next.y + next.height, parent.y + parent.height)
    next.x = Math.max(next.x, parent.x)
    next.y = Math.max(next.y, parent.y)
    next.width = round1(right - next.x)
    next.height = round1(bottom - next.y)
  } else if (screen) {
    const right = Math.min(next.x + next.width, screen.width)
    const bottom = Math.min(next.y + next.height, screen.height)
    next.x = Math.max(next.x, 0)
    next.y = Math.max(next.y, 0)
    next.width = round1(right - next.x)
    next.height = round1(bottom - next.y)
  }
  if (prep.childBounds) {
    const resizedRight = next.x + next.width
    const resizedBottom = next.y + next.height
    next.x = Math.min(next.x, prep.childBounds.left)
    next.y = Math.min(next.y, prep.childBounds.top)
    next.width = round1(Math.max(resizedRight, prep.childBounds.right) - next.x)
    next.height = round1(Math.max(resizedBottom, prep.childBounds.bottom) - next.y)
  }
  if (resized?.type.toUpperCase() === 'POPUP' && screen) {
    const owner = parent ?? { x: 0, y: 0, width: screen.width, height: screen.height }
    return { ...next, ...clampToOwner(next, owner) }
  }
  return next
}

function constrainMove(
  current: Interaction,
  next: Interaction,
  prep: GesturePrep,
  screen: GestureFrameContext['screen'],
): Interaction {
  const primary = prep.subject
  const parent = prep.parent
  if (parent && current.affected.length === 1) {
    next = {
      ...next,
      x: Math.max(parent.x, Math.min(next.x, parent.x + parent.width - current.width)),
      y: Math.max(parent.y, Math.min(next.y, parent.y + parent.height - current.height)),
    }
  }
  if (primary?.type.toUpperCase() === 'POPUP' && screen) {
    const owner = parent ?? { x: 0, y: 0, width: screen.width, height: screen.height }
    const clamped = clampToOwner({ x: next.x, y: next.y, width: current.width, height: current.height }, owner)
    next = { ...next, x: clamped.x, y: clamped.y }
  }
  let appliedDx = next.x - current.startX
  let appliedDy = next.y - current.startY
  for (const item of prep.constrained) {
    const { parent: owner } = item
    appliedDx = Math.max(owner.x - item.x, Math.min(appliedDx, owner.x + owner.width - item.width - item.x))
    appliedDy = Math.max(owner.y - item.y, Math.min(appliedDy, owner.y + owner.height - item.height - item.y))
  }
  if (screen) {
    const currentWidgetsById = new Map(prep.source.map((w) => [w.id, w]))
    for (const item of current.affected) {
      const w = currentWidgetsById.get(item.id)
      const itemWidth = w?.width ?? current.width
      const itemHeight = w?.height ?? current.height
      appliedDx = Math.max(-item.x, Math.min(appliedDx, screen.width - itemWidth - item.x))
      appliedDy = Math.max(-item.y, Math.min(appliedDy, screen.height - itemHeight - item.y))
    }
  }
  next.x = round1(current.startX + appliedDx)
  next.y = round1(current.startY + appliedDy)
  next.positions = Object.fromEntries(
    current.affected.map((item) => [item.id, { x: round1(item.x + appliedDx), y: round1(item.y + appliedDy) }]),
  )
  return next
}

/** True when a move gesture actually changed a position (otherwise it was a tap). */
export function gestureMoved(current: Interaction): boolean {
  return current.affected.some((item) => {
    const position = current.positions[item.id]
    return Boolean(position) && (position.x !== item.x || position.y !== item.y)
  })
}

/**
 * The document after a move: every dropped widget (not only the pressed one)
 * joins the container it lands in, or leaves its container when dropped
 * outside, so cards keep everything drawn on them.
 */
export function widgetsAfterMove(widgets: readonly DesignerWidget[], current: Interaction): DesignerWidget[] {
  const movedWidgets = widgets.map((widget) =>
    current.positions[widget.id] ? { ...widget, ...current.positions[widget.id] } : widget,
  )
  const movedIds = new Set(current.affected.map((item) => item.id))
  const containersTopFirst = movedWidgets
    .map((w, index) => ({ w, index }))
    .filter(({ w }) => isContainerType(w.type) && w.visible !== false)
    .sort((left, right) => right.w.zIndex - left.w.zIndex || right.index - left.index)
    .map(({ w }) => w)
  for (const dropped of movedWidgets) {
    if (!movedIds.has(dropped.id) || isContainerType(dropped.type)) continue
    // Children of a moved card stay in that card.
    if (dropped.parentWidgetId && movedIds.has(dropped.parentWidgetId)) continue
    const cx = dropped.x + dropped.width / 2
    const cy = dropped.y + dropped.height / 2
    const targetParent = containersTopFirst.find(
      (w) => cx >= w.x && cx <= w.x + w.width && cy >= w.y && cy <= w.y + w.height,
    )
    if (targetParent && dropped.parentWidgetId !== targetParent.id) {
      dropped.parentWidgetId = targetParent.id
      // Moved into a container: bring it above the parent so it stays visible.
      if (dropped.zIndex <= targetParent.zIndex) dropped.zIndex = topZIndex(movedWidgets, dropped.id)
    } else if (!targetParent && dropped.parentWidgetId) {
      dropped.parentWidgetId = null
    }
  }
  return movedWidgets
}

export function gestureResized(current: Interaction): boolean {
  return (
    current.x !== current.startX ||
    current.y !== current.startY ||
    current.width !== current.startWidth ||
    current.height !== current.startHeight
  )
}

/** Patches that commit a resize. A `fill` axis resized by hand becomes fixed, otherwise the auto layout would undo it. */
export function resizePatches(widgets: readonly DesignerWidget[], current: Interaction): WidgetBatchPatch[] {
  const widgetsById = new Map(widgets.map((w) => [w.id, w]))
  if (current.affected.length > 1) {
    return current.affected.flatMap((item) => {
      const pos = current.positions[item.id]
      if (!pos) return []
      const widget = widgetsById.get(item.id)
      if (!widget) return []
      const patch = {
        x: pos.x,
        y: pos.y,
        width: pos.width ?? widget.width,
        height: pos.height ?? widget.height,
      }
      const parent = widget.parentWidgetId ? widgetsById.get(widget.parentWidgetId) : undefined
      const layoutPatch = layoutItemPatchForResize(widget, parent, { width: patch.width, height: patch.height })
      return [{ id: item.id, patch, ...(layoutPatch ? { config: layoutPatch } : {}) }]
    })
  }
  const geometry = { x: current.x, y: current.y, width: current.width, height: current.height }
  const resized = widgetsById.get(current.id)
  const resizedParent = resized?.parentWidgetId ? widgetsById.get(resized.parentWidgetId) : undefined
  const layoutPatch = resized ? layoutItemPatchForResize(resized, resizedParent, geometry) : null
  return [{ id: current.id, patch: geometry, ...(layoutPatch ? { config: layoutPatch } : {}) }]
}
