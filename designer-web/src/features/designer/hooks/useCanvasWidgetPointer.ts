import {
  useRef,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react'
import type { TFunction } from 'i18next'
import type { DesignerWidget } from '@/features/widgets/types'
import { FOCUS_CHART_SERIES_EVENT } from '@/features/widgets/utils/chart-series.utils'
import { getTextTemplate } from '@/features/widgets/utils/text-template'
import { isTableCellTextEditable, withColumnWidth, type TableColumnRef } from '@/features/widgets/utils/tag-table.utils'
import type { DesignerCommands } from './useDesignerCommands'
import type { CanvasEditState } from './useCanvasEditState'
import type { LastTap } from './useWidgetGesture'
import { FOCUS_TEXT_TEMPLATE_EVENT } from '../constants/text-template.constants'
import type { DesignerActions } from '../stores/designer.store'
import { chartLegendSeriesAt, isContainerType, isRepeatTap, type Interaction } from '../utils/canvas-gesture.utils'
import { isTableWidget, tableCellKeyAt, tableColumnResizeAt } from '../utils/table-cell.utils'
import type { ResizeHandle } from '../components/CanvasWidget'
import { trackCanvasPointer } from '../utils/canvas-pointer.utils'
import { openModel3DEditor } from './useModel3DEditorRoute'

interface UseCanvasWidgetPointerOptions {
  widgets: DesignerWidget[]
  selectedIds: string[]
  runtime: boolean
  handActive: boolean
  commands?: DesignerCommands
  actions: DesignerActions
  edit: CanvasEditState
  zoomRef: RefObject<number>
  lastWidgetTapRef: RefObject<LastTap | null>
  t: TFunction
  beginInteraction: (
    event: ReactPointerEvent,
    widget: DesignerWidget,
    kind: Interaction['kind'],
    resizeHandle?: ResizeHandle,
    tapCellKey?: string | null,
  ) => void
  beginPan: (event: ReactPointerEvent<HTMLDivElement>, clearSelectionOnClick?: boolean) => void
  movePan: (event: ReactPointerEvent<HTMLDivElement>) => void
  endPan: (event: ReactPointerEvent<HTMLDivElement>) => void
  panRef: RefObject<unknown>
  beginMarquee: (event: ReactPointerEvent<HTMLElement>, targetWidgetId?: string | null) => void
  onWidgetSelect?: (widgetId: string) => void
}

/** Press, double-click and right-click on a widget of the canvas. */
export function useCanvasWidgetPointer({
  widgets,
  selectedIds,
  runtime,
  handActive,
  commands,
  actions,
  edit,
  zoomRef,
  lastWidgetTapRef,
  t,
  beginInteraction,
  beginPan,
  movePan,
  endPan,
  panRef,
  beginMarquee,
  onWidgetSelect,
}: UseCanvasWidgetPointerOptions) {
  const lastDblClickHandledRef = useRef<LastTap | null>(null)
  const {
    editingWidgetId,
    focusedContainerId,
    setFocusedContainerId,
    setEditingWidgetId,
    setEditingCell,
    setEditingLegend,
    setContextMenu,
    onInlineEditEnd,
  } = edit

  /** Selects the widget, enters it (double-click) and starts dragging it when the event is a pointer press. */
  function focusWidget(event: ReactMouseEvent | ReactPointerEvent, widget: DesignerWidget, drag: boolean) {
    setFocusedContainerId(widget.id)
    actions.select([widget.id])
    onWidgetSelect?.(widget.id)
    if (drag && 'pointerId' in event && event.pointerId !== undefined) {
      beginInteraction(event as ReactPointerEvent, widget, 'move')
    }
  }

  function handleWidgetDoubleClick(event: ReactMouseEvent | ReactPointerEvent, widget: DesignerWidget) {
    if (widget.locked || runtime) return
    event.preventDefault()
    event.stopPropagation()

    const now = Date.now()
    if (lastDblClickHandledRef.current?.widgetId === widget.id && now - lastDblClickHandledRef.current.time < 350) {
      return
    }
    lastDblClickHandledRef.current = { widgetId: widget.id, time: now }

    // Double-click on a chart legend item renames its series right on the canvas.
    const legendSeriesId = chartLegendSeriesAt(event)
    if (legendSeriesId) {
      actions.select([widget.id])
      onWidgetSelect?.(widget.id)
      setEditingLegend({ widgetId: widget.id, seriesId: legendSeriesId })
      return
    }

    // Double-click on a table cell types its text right on the canvas.
    const cellKey = isTableWidget(widget) ? tableCellKeyAt(event, widget) : undefined
    if (cellKey) {
      actions.selectTableCell(widget.id, cellKey)
      onWidgetSelect?.(widget.id)
      if (isTableCellTextEditable(widget.config, widget.bindings, cellKey, t)) {
        setEditingCell({ widgetId: widget.id, key: cellKey })
      }
      return
    }

    const type = widget.type.toUpperCase()
    const isTextOrButton = ['TEXT', 'BUTTON', 'PUSH_BUTTON', 'NAVIGATION_BUTTON'].includes(type)
    const hasChildren = widgets.some((w) => w.parentWidgetId === widget.id)

    // Container widget or widget with children: double click focuses into this container widget
    if (isContainerType(type) || hasChildren) {
      focusWidget(event, widget, true)
      return
    }

    // 3D model: opens the full-screen 3D editor (parts, joints, scene objects).
    if (type === 'MODEL_3D') {
      focusWidget(event, widget, false)
      openModel3DEditor(widget.id)
      return
    }

    // Inline-editable Text/Button widget
    if (isTextOrButton) {
      focusWidget(event, widget, false)
      // A text template is edited in the property panel; the inline input would overwrite it with plain text.
      if (getTextTemplate(widget) || widget.bindings?.some((b) => b.property === 'text' && b.tagId)) {
        const widgetId = widget.id
        window.requestAnimationFrame(() =>
          window.dispatchEvent(new CustomEvent(FOCUS_TEXT_TEMPLATE_EVENT, { detail: { widgetId } })),
        )
        return
      }
      setEditingWidgetId(widget.id)
      return
    }

    // For any other widget (shapes, background panels, cards), also focus into it
    focusWidget(event, widget, true)
  }

  /**
   * Drags the right edge of a table header: the column width follows the
   * pointer (previewed on the table's `<col>`), and one widget update is
   * committed on release.
   */
  function beginColumnResize(event: ReactPointerEvent<HTMLDivElement>, widget: DesignerWidget, column: TableColumnRef) {
    if (!selectedIds.includes(widget.id) || selectedIds.length !== 1) {
      actions.select([widget.id])
      onWidgetSelect?.(widget.id)
    }
    const header = event.target instanceof Element ? event.target.closest('th') : null
    const col = header?.closest('table')?.querySelectorAll('col')[header.cellIndex]
    if (!header || !(col instanceof HTMLElement)) return
    const zoom = zoomRef.current || 1
    const startWidth = header.getBoundingClientRect().width / zoom
    const startX = event.clientX
    const previous = col.style.width
    const pointerId = event.pointerId
    let width = Math.round(startWidth)
    let moved = false
    const move = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId) return
      moved = true
      width = Math.max(24, Math.min(2000, Math.round(startWidth + (moveEvent.clientX - startX) / zoom)))
      col.style.width = `${width}px`
    }
    const end = (endEvent: PointerEvent) => {
      if (endEvent.pointerId !== pointerId) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      col.style.width = previous
      if (moved && endEvent.type === 'pointerup') {
        actions.updateWidget(widget.id, { config: withColumnWidth(widget.config, column, width, t) })
      }
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  function handleWidgetPointerDown(event: ReactPointerEvent<HTMLDivElement>, widget: DesignerWidget) {
    if (!event.isPrimary) return

    if (editingWidgetId && editingWidgetId !== widget.id) {
      onInlineEditEnd()
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }

    // Hand tool (H or Space held): pressing a widget only pans the view, like Figma.
    if (handActive) {
      event.stopPropagation()
      beginPan(event, false)
      return
    }

    const isDoubleClick = event.detail === 2 || isRepeatTap(lastWidgetTapRef.current, widget.id)

    // Right edge of a table header: drag sets the column width, double-click goes back to auto.
    const resizeColumn =
      !runtime && !widget.locked && event.button === 0 ? tableColumnResizeAt(event, widget) : undefined
    if (resizeColumn) {
      event.preventDefault()
      event.stopPropagation()
      lastWidgetTapRef.current = null
      if (event.detail === 2) {
        actions.updateWidget(widget.id, { config: withColumnWidth(widget.config, resizeColumn, undefined, t) })
      } else {
        beginColumnResize(event, widget, resizeColumn)
      }
      return
    }

    if (isDoubleClick && event.button === 0) {
      lastWidgetTapRef.current = null
      event.preventDefault()
      event.stopPropagation()
      handleWidgetDoubleClick(event, widget)
      return
    }

    // A legend item of a chart: show its series in the inspector (double-click renames it).
    const legendSeriesId = !runtime && event.button === 0 ? chartLegendSeriesAt(event) : undefined
    if (legendSeriesId) {
      const detail = { widgetId: widget.id, seriesId: legendSeriesId }
      window.requestAnimationFrame(() => window.dispatchEvent(new CustomEvent(FOCUS_CHART_SERIES_EVENT, { detail })))
    }

    // Ctrl/⌘ + drag always draws a selection box, even when it starts on a widget.
    if (event.ctrlKey || event.metaKey) {
      event.stopPropagation()
      if (focusedContainerId && focusedContainerId !== widget.id) setFocusedContainerId(null)
      beginMarquee(event, null)
      return
    }

    const isFocused = focusedContainerId === widget.id
    const isSelected = selectedIds.includes(widget.id)
    const cellKey = runtime ? undefined : tableCellKeyAt(event, widget)
    // A selected (or entered) widget is dragged right away; the whole selection moves together.
    // On a selected table a tap (no drag) still selects the cell under the pointer.
    if (isFocused || isSelected) {
      beginInteraction(event, widget, 'move', undefined, isTableWidget(widget) ? (cellKey ?? null) : undefined)
      return
    }

    // A cell of a table is a Text widget inside it: pressing one selects the cell
    // (not the table) and never starts a drag or a runtime action.
    if (cellKey && event.button === 0 && !event.shiftKey) {
      event.preventDefault()
      event.stopPropagation()
      actions.selectTableCell(widget.id, cellKey)
      onWidgetSelect?.(widget.id)
      return
    }

    // Leaving an entered container by pressing a widget outside of it.
    if (focusedContainerId && focusedContainerId !== widget.id) {
      setFocusedContainerId(null)
    }

    // An unselected container (Frame, Panel, Group, ...) or a locked widget behaves like
    // a Figma frame/background: dragging on it draws a selection box over the widgets
    // on top of it, while a plain click selects it.
    const isContainerWidget = isContainerType(widget.type) || widgets.some((w) => w.parentWidgetId === widget.id)
    if (isContainerWidget || widget.locked) {
      event.stopPropagation()
      beginMarquee(event, widget.id)
      return
    }

    // Any other widget: press selects it (Shift adds/removes), drag moves it at once.
    actions.clearTableCell()
    beginInteraction(event, widget, 'move')
  }

  function openContextMenu(event: ReactMouseEvent, widgetId: string) {
    event.preventDefault()
    event.stopPropagation()
    if (!commands) return
    // Right-clicking a table cell selects it and adds its row/column actions to the menu.
    const widget = runtime ? undefined : widgets.find((item) => item.id === widgetId)
    const cellKey = widget && !widget.locked ? tableCellKeyAt(event, widget) : undefined
    if (cellKey) {
      actions.selectTableCell(widgetId, cellKey)
      onWidgetSelect?.(widgetId)
      setContextMenu({ x: event.clientX, y: event.clientY, tableCell: { widgetId, key: cellKey } })
      return
    }
    // Right-clicking inside the selection keeps it, so the menu acts on all selected widgets.
    // So does a locked widget (usually the background) under a selection: a click that just
    // misses the selected widgets must not swap them for the locked one.
    const keepSelection = selectedIds.includes(widgetId) || Boolean(widget?.locked && selectedIds.length)
    if (!keepSelection) {
      actions.select([widgetId])
      onWidgetSelect?.(widgetId)
    }
    setContextMenu({ x: event.clientX, y: event.clientY })
  }

  function openCanvasContextMenu(event: ReactMouseEvent) {
    if (!commands || event.defaultPrevented) return
    event.preventDefault()
    actions.clearSelection()
    setContextMenu({ x: event.clientX, y: event.clientY })
  }

  /** Press on the empty canvas: leaves editing, clears the selection, then pans (hand tool) or draws a marquee. */
  function handleViewportPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (editingWidgetId) onInlineEditEnd()
    if (focusedContainerId) setFocusedContainerId(null)
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (!event.shiftKey) {
      actions.clearSelection()
      actions.clearTableCell()
    }
    if (handActive) beginPan(event)
    else beginMarquee(event)
  }

  function handleViewportPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    trackCanvasPointer({ clientX: event.clientX, clientY: event.clientY })
    if (panRef.current) movePan(event)
  }

  function handleViewportPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (panRef.current) endPan(event)
  }

  return {
    handleWidgetPointerDown,
    handleWidgetDoubleClick,
    openContextMenu,
    openCanvasContextMenu,
    handleViewportPointerDown,
    handleViewportPointerMove,
    handleViewportPointerUp,
  }
}
