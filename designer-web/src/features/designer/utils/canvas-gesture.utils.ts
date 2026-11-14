import type { DesignerWidget } from '@/features/widgets/types'
import type { ResizeHandle } from '../components/CanvasWidget'
import { readAutoLayout } from './auto-layout.utils'
import type { AlignmentGuide, DistanceGuide } from './smart-guides.utils'
import { resizeTemplateChildren } from './template-resize.utils'
import { widgetResizeRules } from './widget-resize.utils'

export const MIN_WIDGET_SIZE = 20
/** Client pixels a pointer must travel before a widget starts to move or resize. */
export const TOUCH_DRAG_THRESHOLD = 6
export const POINTER_DRAG_THRESHOLD = 3
export const NO_ALIGNMENT_GUIDES: AlignmentGuide[] = []
export const NO_DISTANCE_GUIDES: DistanceGuide[] = []
/** Id of the gesture that resizes a multi-selection as a whole. */
export const SELECTION_GESTURE_ID = '__selection__'

export interface Interaction {
  id: string
  pointerId: number
  captureTarget: Element
  kind: 'move' | 'resize'
  resizeHandle?: ResizeHandle
  /** Corner drags keep this width / height ratio. */
  aspectRatio?: number
  startClientX: number
  startClientY: number
  startX: number
  startY: number
  startWidth: number
  startHeight: number
  x: number
  y: number
  width: number
  height: number
  affected: Array<{ id: string; x: number; y: number; width?: number; height?: number }>
  positions: Record<string, { x: number; y: number; width?: number; height?: number }>
  /**
   * Wrapper elements of the affected widgets. While the pointer moves, their
   * geometry is written directly, so a drag frame costs no React render; the
   * store is updated once on pointerup.
   */
  elements: Map<string, HTMLElement>
  /** False until the pointer has moved past the drag threshold. */
  started: boolean
  /** A tap (no drag) on a widget of a multi-selection selects only that widget. */
  collapseSelectionOnTap: boolean
  /**
   * Press on a cell of an already selected table: a tap selects that cell,
   * `null` (press on the table frame or title) goes back to the table, and a
   * drag moves the table as usual.
   */
  tapCellKey?: string | null
  /** Lookups for the pointer frames, derived once per gesture (see `prepareGesture`). */
  prep: GesturePrep
}

/**
 * What every pointer frame of a drag or resize needs from the document,
 * looked up once when the gesture starts instead of filtering all widgets per
 * frame. Rebuilt when the document changes during the gesture (`source`).
 */
export interface GesturePrep {
  source: readonly DesignerWidget[]
  /** Visible widgets the subject can snap to. */
  targets: DesignerWidget[]
  subject: DesignerWidget | undefined
  parent: DesignerWidget | undefined
  /** Resize of a container: bounds of its direct children, which it must keep enclosing. */
  childBounds: { left: number; top: number; right: number; bottom: number } | null
  /** Move: affected widgets whose parent stays put, so the move is limited to that parent. */
  constrained: Array<{ x: number; y: number; width: number; height: number; parent: DesignerWidget }>
}

export const isContainerType = (type?: string) => {
  const t = (type || '').toUpperCase()
  return t === 'GROUP' || t === 'FRAME' || t === 'PANEL' || t === 'CONTAINER' || t === 'POPUP' || t === 'REPEATER'
}

export function prepareGesture(
  interaction: Pick<Interaction, 'id' | 'kind' | 'affected'>,
  widgets: readonly DesignerWidget[],
): GesturePrep {
  const widgetsById = new Map(widgets.map((widget) => [widget.id, widget]))
  const affectedIds = new Set(interaction.affected.map((item) => item.id))
  const subject = widgetsById.get(interaction.id)
  const parent = subject?.parentWidgetId ? widgetsById.get(subject.parentWidgetId) : undefined
  const excluded = interaction.kind === 'move' ? affectedIds : new Set([interaction.id])
  const targets = widgets.filter((widget) => !excluded.has(widget.id) && widget.visible !== false)

  let childBounds: GesturePrep['childBounds'] = null
  // Auto-layout containers re-arrange their children instead, so they may shrink freely.
  if (
    interaction.kind === 'resize' &&
    subject &&
    isContainerType(subject.type) &&
    !readAutoLayout(subject.config) &&
    subject.config.scaleTemplateChildren !== true &&
    !subject.config.layoutTemplateKey
  ) {
    const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
    let hasChildren = false
    for (const widget of widgets) {
      if (widget.parentWidgetId !== subject.id) continue
      hasChildren = true
      bounds.left = Math.min(bounds.left, widget.x)
      bounds.top = Math.min(bounds.top, widget.y)
      bounds.right = Math.max(bounds.right, widget.x + widget.width)
      bounds.bottom = Math.max(bounds.bottom, widget.y + widget.height)
    }
    if (hasChildren) childBounds = bounds
  }

  const constrained: GesturePrep['constrained'] = []
  if (interaction.kind === 'move') {
    for (const item of interaction.affected) {
      const child = widgetsById.get(item.id)
      const owner =
        child?.parentWidgetId && !affectedIds.has(child.parentWidgetId)
          ? widgetsById.get(child.parentWidgetId)
          : undefined
      if (child && owner)
        constrained.push({ x: item.x, y: item.y, width: child.width, height: child.height, parent: owner })
    }
  }

  return { source: widgets, targets, subject, parent, childBounds, constrained }
}

export function findPopupOwnerId(
  widget: DesignerWidget,
  widgetsById: ReadonlyMap<string, DesignerWidget>,
): string | null {
  let current: DesignerWidget | undefined = widget
  const visited = new Set<string>()
  while (current && !visited.has(current.id)) {
    visited.add(current.id)
    if (current.type.toUpperCase() === 'POPUP') return current.id
    current = current.parentWidgetId ? widgetsById.get(current.parentWidgetId) : undefined
  }
  return null
}

type Geometry = { x: number; y: number; width?: number; height?: number }

function placeElement(element: HTMLElement, geometry: Geometry) {
  element.style.left = `${geometry.x}px`
  element.style.top = `${geometry.y}px`
  if (geometry.width !== undefined) element.style.width = `${geometry.width}px`
  if (geometry.height !== undefined) element.style.height = `${geometry.height}px`
}

export function applyInteractionStyles(interaction: Interaction) {
  if (interaction.kind === 'resize') {
    if (interaction.affected.length > 1) {
      const selectionEl = interaction.elements.get(SELECTION_GESTURE_ID)
      if (selectionEl) placeElement(selectionEl, interaction)
      for (const [id, element] of interaction.elements) {
        if (id === SELECTION_GESTURE_ID) continue
        const pos = interaction.positions[id]
        if (pos) placeElement(element, pos)
      }
      return
    }
    const element = interaction.elements.get(interaction.id)
    if (!element) return
    placeElement(element, interaction)
    const preview = resizeTemplateChildren(
      interaction.prep.source.map((widget) =>
        widget.id === interaction.id
          ? { ...widget, x: interaction.x, y: interaction.y, width: interaction.width, height: interaction.height }
          : widget,
      ),
      interaction.prep.source,
    )
    for (const widget of preview) {
      if (widget.id === interaction.id) continue
      const child = interaction.elements.get(widget.id)
      if (child) placeElement(child, widget)
    }
    return
  }
  for (const [id, element] of interaction.elements) {
    const position = interaction.positions[id]
    if (position) placeElement(element, { x: position.x, y: position.y })
  }
}

/** Puts the wrappers back where React last rendered them. */
export function restoreInteractionStyles(interaction: Interaction) {
  const start = {
    x: interaction.startX,
    y: interaction.startY,
    width: interaction.startWidth,
    height: interaction.startHeight,
  }
  if (interaction.kind === 'resize') {
    if (interaction.affected.length > 1) {
      const selectionEl = interaction.elements.get(SELECTION_GESTURE_ID)
      if (selectionEl) placeElement(selectionEl, start)
      for (const item of interaction.affected) {
        const element = interaction.elements.get(item.id)
        if (element) placeElement(element, item)
      }
      return
    }
    const element = interaction.elements.get(interaction.id)
    if (!element) return
    placeElement(element, start)
    for (const widget of interaction.prep.source) {
      if (widget.id === interaction.id) continue
      const child = interaction.elements.get(widget.id)
      if (child) placeElement(child, widget)
    }
    return
  }
  for (const item of interaction.affected) {
    const element = interaction.elements.get(item.id)
    if (element) placeElement(element, { x: item.x, y: item.y })
  }
}

/** Wrapper elements (direct children of the canvas) of the given widgets. */
export function collectWidgetElements(canvas: HTMLElement | null, ids: ReadonlySet<string>) {
  const elements = new Map<string, HTMLElement>()
  canvas?.querySelectorAll<HTMLElement>(':scope > [data-widget-id]').forEach((element) => {
    const id = element.dataset.widgetId
    if (id && ids.has(id)) elements.set(id, element)
  })
  return elements
}

function sameGuide<T extends object>(left: T, right: T): boolean {
  const keys = Object.keys(left) as Array<keyof T>
  return keys.length === Object.keys(right).length && keys.every((key) => Object.is(left[key], right[key]))
}

/** Guides are recomputed every drag frame; equal lists keep the previous state so nothing re-renders. */
export function sameGuides<T extends object>(left: readonly T[], right: readonly T[]): boolean {
  return (
    left === right || (left.length === right.length && left.every((guide, index) => sameGuide(guide, right[index])))
  )
}

/** A second tap on the same widget within 400 ms counts as a double-click (touch has no `detail === 2`). */
export function isRepeatTap(lastTap: { widgetId: string; time: number } | null, widgetId: string): boolean {
  return lastTap !== null && lastTap.widgetId === widgetId && Date.now() - lastTap.time < 400
}

export function clampToOwner(
  rect: { x: number; y: number; width: number; height: number },
  owner: { x: number; y: number; width: number; height: number },
) {
  const width = Math.min(Math.max(MIN_WIDGET_SIZE, rect.width), owner.width)
  const height = Math.min(Math.max(MIN_WIDGET_SIZE, rect.height), owner.height)
  return {
    x: Math.max(owner.x, Math.min(rect.x, owner.x + owner.width - width)),
    y: Math.max(owner.y, Math.min(rect.y, owner.y + owner.height - height)),
    width,
    height,
  }
}

/** Series id of the chart legend item under the pointer, if any. */
export function chartLegendSeriesAt(event: { target: EventTarget | null }): string | undefined {
  const target = event.target instanceof Element ? event.target : null
  return target?.closest('[data-chart-legend-item]')?.getAttribute('data-chart-legend-item') ?? undefined
}

/** The parts of the resize rules a gesture carries (the handles are filtered by CanvasWidget). */
export function resizeRulesOf(widget: DesignerWidget): Pick<Interaction, 'aspectRatio'> {
  return { aspectRatio: widgetResizeRules(widget).aspectRatio }
}

/** Corner drag that keeps the width / height ratio of the start; the larger pointer change leads. */
export function resizeKeepingRatio(
  interaction: Interaction,
  ratio: number,
  dx: number,
  dy: number,
  snap: (value: number) => number,
): Interaction {
  const handle = interaction.resizeHandle ?? 'se'
  const signX = handle.includes('w') ? -1 : 1
  const signY = handle.includes('n') ? -1 : 1
  const fromX = interaction.startWidth + signX * dx
  const fromY = (interaction.startHeight + signY * dy) * ratio
  const raw = Math.abs(fromX - interaction.startWidth) >= Math.abs(fromY - interaction.startWidth) ? fromX : fromY
  const width = Math.round(Math.max(MIN_WIDGET_SIZE, MIN_WIDGET_SIZE * ratio, snap(raw)) * 10) / 10
  const height = Math.round((width / ratio) * 10) / 10
  const right = interaction.startX + interaction.startWidth
  const bottom = interaction.startY + interaction.startHeight
  return {
    ...interaction,
    x: handle.includes('w') ? Math.round((right - width) * 10) / 10 : interaction.startX,
    y: handle.includes('n') ? Math.round((bottom - height) * 10) / 10 : interaction.startY,
    width,
    height,
  }
}

export function resizeFromHandle(
  interaction: Interaction,
  dx: number,
  dy: number,
  snap: (value: number) => number,
): Interaction {
  const handle = interaction.resizeHandle ?? 'se'
  const right = interaction.startX + interaction.startWidth
  const bottom = interaction.startY + interaction.startHeight
  let x = interaction.startX
  let y = interaction.startY
  let width = interaction.startWidth
  let height = interaction.startHeight

  if (handle.includes('w')) {
    x = Math.min(snap(interaction.startX + dx), right - MIN_WIDGET_SIZE)
    width = Math.round((right - x) * 10) / 10
  } else if (handle.includes('e')) {
    width = Math.round(Math.max(MIN_WIDGET_SIZE, snap(interaction.startWidth + dx)) * 10) / 10
  }

  if (handle.includes('n')) {
    y = Math.min(snap(interaction.startY + dy), bottom - MIN_WIDGET_SIZE)
    height = Math.round((bottom - y) * 10) / 10
  } else if (handle.includes('s')) {
    height = Math.round(Math.max(MIN_WIDGET_SIZE, snap(interaction.startHeight + dy)) * 10) / 10
  }

  return { ...interaction, x, y, width, height }
}
