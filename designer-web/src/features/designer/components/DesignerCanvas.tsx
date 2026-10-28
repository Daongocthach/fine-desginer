import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { createPortal } from 'react-dom'
import { useShallow } from 'zustand/react/shallow'
import { useStableCallback } from '@/hooks/useStableCallback'
import type { ProjectLanguage } from '@/features/projects/types'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import type { TagValueSnapshot } from '@/features/tags/types'
import { isTableCellTextEditable } from '@/features/widgets/utils/tag-table.utils'
import { useSimulatorOverrides, useSimulatorTagValues } from '../hooks/useSimulatorValues'
import type { DesignerCommands } from '../hooks/useDesignerCommands'
import { useCanvasDisplay, useAltDistanceGuides } from '../hooks/useCanvasDisplay'
import { useCanvasDrop } from '../hooks/useCanvasDrop'
import { useCanvasEditState, type ContextMenuState } from '../hooks/useCanvasEditState'
import { useCanvasKeyboard } from '../hooks/useCanvasKeyboard'
import { useCanvasMarquee } from '../hooks/useCanvasMarquee'
import { useCanvasPan } from '../hooks/useCanvasPan'
import { useCanvasPinch } from '../hooks/useCanvasPinch'
import { useCanvasViewport } from '../hooks/useCanvasViewport'
import { useCanvasWidgetPointer } from '../hooks/useCanvasWidgetPointer'
import { useWidgetGesture, type LastTap } from '../hooks/useWidgetGesture'
import { CANVAS_MARQUEE_Z_INDEX } from '../constants'
import { useDesignerPreferences } from '../stores/designer-preferences.store'
import { useDesignerActions, useDesignerStore } from '../stores/designer.store'
import { selectSelectedCell } from '../stores/designer.selectors'
import type { TagSummary } from '../utils/binding.utils'
import { boundsOf } from '../utils/widget-arrange.utils'
import { registerCanvasElement, trackCanvasPointer } from '../utils/canvas-pointer.utils'
import { tableCellMenuSections } from '../utils/table-cell-menu.utils'
import {
  CANVAS_HORIZONTAL_GUTTER,
  CANVAS_VERTICAL_GUTTER,
  gridLineColor,
  type PinchState,
} from '../utils/canvas-viewport.utils'
import type { ActiveRotationGuideState } from './SmartGuidesOverlay'
import type { PalettePointerDrop } from './DesignerSidebar'
import { CanvasContextMenu } from './CanvasContextMenu'
import { CanvasRulers, RULER_SIZE } from './CanvasRulers'
import { CanvasSelectionBounds } from './CanvasSelectionBounds'
import { CanvasStatusBar } from './CanvasStatusBar'
import { CanvasToolbar } from './CanvasToolbar'
import { CanvasWidget, type ResizeHandle } from './CanvasWidget'
import { ChartLegendInlineEditor } from './ChartLegendInlineEditor'
import { CollaboratorsOverlay } from './CollaboratorsOverlay'
import { MasterScreenUnderlay } from './MasterScreenUnderlay'
import { SmartGuidesOverlay } from './SmartGuidesOverlay'
import { TableCellInlineEditor } from './TableCellInlineEditor'

interface DesignerCanvasProps {
  showGrid?: boolean
  gridColor?: string
  runtime?: boolean
  locale?: string
  projectLanguages?: ProjectLanguage[]
  localeSwitchPending?: boolean
  onLocaleChange?: (locale: string) => void
  onWidgetSelect?: (widgetId: string) => void
  palettePointerDrop?: PalettePointerDrop | null
  zoomTarget?: { id: number; widgetId: string } | null
  /** Live values; defaults to the simulator values of `DesignerSimulatorProvider`. */
  tagValues?: TagValueSnapshot
  /** Editing commands; enables the selection toolbar and the context menu. */
  commands?: DesignerCommands
  /** Project tags, used when a tag is dropped onto the canvas. */
  tags?: readonly TagSummary[]
  onBulkBinding?: () => void
  onRepeatForTags?: () => void
  onSaveComponent?: () => void
  onShowShortcuts?: () => void
  /** A saved component was dropped or clicked in the palette; `at` is its center in screen pixels. */
  onSymbolInsert?: (symbolId: string, at: { x: number; y: number }) => void
}

/** Above this many widgets, off-screen widgets skip rendering work (see CanvasWidget `cull`). */
const CULL_WIDGET_THRESHOLD = 150

export function DesignerCanvas({
  showGrid = true,
  gridColor = '#94a3b8',
  runtime = false,
  locale,
  projectLanguages,
  localeSwitchPending = false,
  onLocaleChange,
  onWidgetSelect,
  palettePointerDrop,
  zoomTarget,
  tagValues: tagValuesProp,
  commands,
  tags,
  onBulkBinding,
  onRepeatForTags,
  onSaveComponent,
  onShowShortcuts,
  onSymbolInsert,
}: DesignerCanvasProps) {
  const { t } = useTranslation()
  const simulatorValues = useSimulatorTagValues()
  const simulatorOverrides = useSimulatorOverrides()
  const forcedCount = Object.keys(simulatorOverrides.values).length
  const tagValues = tagValuesProp ?? simulatorValues
  const state = useDesignerStore(
    useShallow((s) => ({
      canRedo: s.future.length > 0,
      canUndo: s.past.length > 0,
      gridSize: s.gridSize,
      screen: s.screen,
      selectedIds: s.selectedIds,
      snapToGrid: s.snapToGrid,
      widgets: s.widgets,
      zoom: s.zoom,
    })),
  )
  const selectedCell = useDesignerStore(selectSelectedCell)
  const actions = useDesignerActions()
  const { screen, widgets, selectedIds, zoom, gridSize } = state
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const selectionBounds = useMemo(
    () => boundsOf(widgets.filter((widget) => selectedIdSet.has(widget.id))),
    [selectedIdSet, widgets],
  )
  const smartGuidesEnabled = useDesignerPreferences((prefs) => prefs.smartGuides)
  const showRulers = useDesignerPreferences((prefs) => prefs.showRulers)
  const setPreference = useDesignerPreferences((prefs) => prefs.setPreference)
  const rememberWidgetType = useDesignerPreferences((prefs) => prefs.rememberWidgetType)

  const canvasRef = useRef<HTMLDivElement>(null)
  // Pastes land under the mouse: the canvas is what its pointer position maps to. Re-registered each render in case the element changed.
  useEffect(() => {
    registerCanvasElement(canvasRef.current)
    return () => registerCanvasElement(null)
  })
  /** Zoom-sized box around the canvas; receives the transient pinch transform. */
  const stageRef = useRef<HTMLDivElement>(null)
  const scrollportRef = useRef<HTMLDivElement>(null)
  const pinchRef = useRef<PinchState | null>(null)
  const lastWidgetTapRef = useRef<LastTap | null>(null)
  const [hoveredWidgetId, setHoveredWidgetId] = useState<string | null>(null)
  const [activeRotationGuide, setActiveRotationGuide] = useState<ActiveRotationGuideState | null>(null)

  const edit = useCanvasEditState(widgets, selectedCell, actions)
  const { focusedContainerId, setFocusedContainerId, editingWidgetId, onInlineEditEnd } = edit

  const viewport = useCanvasViewport({ screen, zoom, widgets, actions, zoomTarget, scrollportRef, canvasRef, stageRef })
  const { handleFitToWindow } = viewport
  const { tool, setTool, altPressed, handActive } = useCanvasKeyboard(handleFitToWindow)

  const gesture = useWidgetGesture({
    widgets,
    selectedIds,
    zoom,
    snapToGrid: state.snapToGrid,
    gridSize,
    screen,
    smartGuides: smartGuidesEnabled,
    actions,
    canvasRef,
    pinchRef,
    selectionBounds,
    lastWidgetTapRef,
    onWidgetSelect,
  })
  const { marquee, beginMarquee, cancelMarquee } = useCanvasMarquee({
    widgets,
    selectedIds,
    zoom,
    screen,
    actions,
    canvasRef,
    pinchRef,
    lastWidgetTapRef,
    onWidgetSelect,
  })
  const { isPanning, panRef, beginPan, movePan, endPan, cancelPan } = useCanvasPan(scrollportRef, pinchRef, actions)
  useCanvasPinch({
    pinchRef,
    scrollportRef,
    canvasRef,
    stageRef,
    zoomRef: viewport.zoomRef,
    zoomAnchorRef: viewport.zoomAnchorRef,
    pinchCommitRef: viewport.pinchCommitRef,
    actions,
    onPinchStart: () => {
      cancelPan()
      gesture.cancelInteraction()
      cancelMarquee()
    },
  })

  const pointer = useCanvasWidgetPointer({
    widgets,
    selectedIds,
    runtime,
    handActive,
    commands,
    actions,
    edit,
    zoomRef: viewport.zoomRef,
    lastWidgetTapRef,
    t,
    beginInteraction: gesture.beginInteraction,
    beginPan,
    beginMarquee,
    onWidgetSelect,
  })
  const { handleDrop } = useCanvasDrop({
    screen,
    widgets,
    selectedIds,
    zoom,
    snapToGrid: state.snapToGrid,
    gridSize,
    smartGuides: smartGuidesEnabled,
    actions,
    canvasRef,
    scrollportRef,
    tags,
    palettePointerDrop,
    rememberWidgetType,
    onWidgetSelect,
    onSymbolInsert,
    t,
  })
  const projectId = screen?.projectId
  const display = useCanvasDisplay({ widgets, selectedIds, projectId, locale, projectLanguages })
  const { popupOwnerIds, displayWidgetsById, shownPopups, focusedPopupId, focusedPopup, focusedPopupOwner } = display
  const altDistanceGuides = useAltDistanceGuides({
    enabled: smartGuidesEnabled && altPressed && !gesture.interaction,
    widgets,
    selectedIds,
    hoveredWidgetId,
    screen,
  })
  const effectiveGridColor = useMemo(() => gridLineColor(gridColor), [gridColor])

  /** Row/column actions of a right-clicked table cell (first sections of the context menu). */
  const tableMenuSections = (cell: ContextMenuState['tableCell']) => {
    const widget = cell ? widgets.find((item) => item.id === cell.widgetId) : undefined
    if (!cell || !widget) return undefined
    return tableCellMenuSections(widget, cell.key, t, {
      apply: (patch) => actions.updateWidget(widget.id, patch),
      selectCell: (key) => (key ? actions.selectTableCell(widget.id, key) : actions.clearTableCell()),
      editText: () => edit.setEditingCell({ widgetId: widget.id, key: cell.key }),
    })
  }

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

  // Stable handlers keep CanvasWidget's memo effective; they always run the latest closure.
  const onWidgetPointerDown = useStableCallback(pointer.handleWidgetPointerDown)
  const onResizeStart = useStableCallback((event: ReactPointerEvent, widget: DesignerWidget, handle: ResizeHandle) =>
    gesture.beginInteraction(event, widget, 'resize', handle),
  )
  const onMultiResizeStart = useStableCallback(gesture.beginMultiResize)
  const onWidgetContextMenu = useStableCallback(pointer.openContextMenu)
  const onWidgetDoubleClick = useStableCallback(pointer.handleWidgetDoubleClick)
  const onWidgetHoverChange = useCallback((widgetId: string, hovered: boolean) => {
    setHoveredWidgetId((previous) => (hovered ? widgetId : previous === widgetId ? null : previous))
  }, [])
  // Typing on the canvas is one undo step per edit session, like the property panel.
  const onInlineTextChange = useCallback(
    (widgetId: string, text: string) =>
      actions.updateWidgetConfig(widgetId, { text }, { historyGroup: `inline:${widgetId}:text` }),
    [actions],
  )
  const onInlineConfigChange = useCallback(
    (widgetId: string, patch: WidgetConfig) =>
      actions.updateWidgetConfig(widgetId, patch, { historyGroup: `inline:${widgetId}:text` }),
    [actions],
  )
  const onRotateCommit = useCallback(
    (widgetId: string, rotation: number) => {
      setActiveRotationGuide(null)
      actions.updateWidget(widgetId, { rotation })
    },
    [actions],
  )
  const onRotateGuideChange = useCallback((guideState: ActiveRotationGuideState | null) => {
    setActiveRotationGuide(guideState)
  }, [])

  const cull = widgets.length > CULL_WIDGET_THRESHOLD
  // Built only when something the widgets show changes, not for guide, hover or marquee updates.
  const widgetElements = useMemo(
    () =>
      widgets.map((widget) => {
        const popupOwnerId = popupOwnerIds.get(widget.id) ?? null
        if (popupOwnerId && popupOwnerId !== focusedPopupId) return null
        const popupWidget = widget.type.toUpperCase() === 'POPUP'
        const focusedPopupLayer = popupOwnerId === focusedPopupId
        return (
          <CanvasWidget
            key={widget.id}
            widget={widget}
            zoom={zoom}
            renderedWidget={shownPopups.get(widget.id) ?? displayWidgetsById.get(widget.id) ?? widget}
            zIndex={focusedPopupLayer ? 10001 + (popupWidget ? 0 : widget.zIndex + 1) : widget.zIndex}
            selected={selectedIdSet.has(widget.id)}
            selectedCellKey={selectedCell?.widgetId === widget.id ? selectedCell.key : undefined}
            editing={editingWidgetId === widget.id}
            focused={focusedContainerId === widget.id}
            focusedContainer={focusedContainerId === widget.id}
            handActive={handActive}
            showResizeHandles={
              focusedContainerId === widget.id || (selectedIdSet.has(widget.id) && selectedIds.length === 1)
            }
            values={tagValues}
            projectId={projectId}
            runtime={runtime}
            locale={locale}
            projectLanguages={projectLanguages}
            onLocaleChange={onLocaleChange}
            onWidgetPointerDown={onWidgetPointerDown}
            onResizeStart={onResizeStart}
            onContextMenu={onWidgetContextMenu}
            onDoubleClick={onWidgetDoubleClick}
            onHoverChange={onWidgetHoverChange}
            onInlineTextChange={onInlineTextChange}
            onInlineConfigChange={onInlineConfigChange}
            onRotateCommit={runtime ? undefined : onRotateCommit}
            onRotateGuideChange={runtime ? undefined : onRotateGuideChange}
            cull={cull}
            onInlineEditEnd={onInlineEditEnd}
          />
        )
      }),
    [
      zoom,
      cull,
      editingWidgetId,
      focusedContainerId,
      focusedPopupId,
      handActive,
      locale,
      onInlineConfigChange,
      onInlineEditEnd,
      onInlineTextChange,
      onLocaleChange,
      onResizeStart,
      onRotateCommit,
      onRotateGuideChange,
      onWidgetContextMenu,
      onWidgetDoubleClick,
      onWidgetHoverChange,
      onWidgetPointerDown,
      popupOwnerIds,
      projectId,
      projectLanguages,
      runtime,
      selectedIdSet,
      selectedCell,
      displayWidgetsById,
      shownPopups,
      selectedIds,
      widgets,
      tagValues,
    ],
  )

  const { contextMenu, setContextMenu, activeEditingCell, editingTable, editingLegend, editingLegendWidget } = edit

  return (
    <section className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-muted">
      <CanvasToolbar
        tool={tool}
        onToolChange={setTool}
        canUndo={state.canUndo}
        canRedo={state.canRedo}
        onUndo={actions.undo}
        onRedo={actions.redo}
        onShowShortcuts={onShowShortcuts}
        locale={locale}
        projectLanguages={projectLanguages}
        localeSwitchPending={localeSwitchPending}
        onLocaleChange={onLocaleChange}
      />
      <div className="relative flex min-h-0 flex-1 flex-col">
        {showRulers && screen && (
          <CanvasRulers scrollportRef={scrollportRef} canvasRef={canvasRef} zoom={zoom} selection={selectionBounds} />
        )}
        <div
          ref={scrollportRef}
          // No iOS long-press callout or image drag: both cancel the pointer mid-gesture.
          className={`relative flex-1 min-h-0 touch-none overflow-auto [-webkit-touch-callout:none] [&_img]:[-webkit-user-drag:none] ${handActive ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'}`}
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerLeave={() => trackCanvasPointer(null)}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerUp}
          onDoubleClick={(event) => {
            if (event.target !== event.currentTarget && event.target !== canvasRef.current) return
            setFocusedContainerId(null)
            if (editingWidgetId) onInlineEditEnd()
            actions.clearSelection()
            actions.clearTableCell()
          }}
          onContextMenu={pointer.openCanvasContextMenu}
          onDragOver={(event) => {
            event.preventDefault()
            event.dataTransfer.dropEffect = 'copy'
          }}
          onDrop={handleDrop}
          style={showRulers && screen ? { paddingTop: RULER_SIZE, paddingLeft: RULER_SIZE } : undefined}
        >
          <div
            style={
              screen
                ? {
                    width: `calc(${screen.width * zoom}px + max(${CANVAS_HORIZONTAL_GUTTER}px, 100%))`,
                    height: `calc(${screen.height * zoom}px + max(${CANVAS_VERTICAL_GUTTER}px, 100%))`,
                  }
                : undefined
            }
            className="flex min-h-full min-w-full items-center justify-center"
          >
            {screen ? (
              <div
                ref={stageRef}
                style={{ width: screen.width * zoom, height: screen.height * zoom }}
                // `isolate` keeps collaborator cursors inside the stage, below portal popups.
                // `designer-canvas-stage` keeps widget text at runtime size (see globals.css).
                className="designer-canvas-stage relative isolate shrink-0"
              >
                <div
                  ref={canvasRef}
                  role="region"
                  aria-label={t('designer.canvas.surface')}
                  onDragOver={(event) => {
                    event.preventDefault()
                    event.dataTransfer.dropEffect = 'copy'
                  }}
                  onDrop={handleDrop}
                  style={{
                    width: screen.width,
                    height: screen.height,
                    transform: `scale(${zoom})`,
                    transformOrigin: 'top left',
                    backgroundColor: screen.background || '#ffffff',
                    // A fine grid (e.g. 0.5 px) still snaps but is not drawn: its lines would fill the screen.
                    backgroundImage:
                      showGrid && gridSize * zoom >= 4
                        ? `linear-gradient(to right, ${effectiveGridColor} 1px, transparent 1px), linear-gradient(to bottom, ${effectiveGridColor} 1px, transparent 1px)`
                        : 'none',
                    backgroundSize: `${gridSize}px ${gridSize}px`,
                  }}
                  className="absolute left-0 top-0 overflow-hidden border border-border shadow-2xl"
                >
                  {!runtime && (
                    <MasterScreenUnderlay
                      screenId={screen.id}
                      config={screen.config}
                      projectId={screen.projectId}
                      values={tagValues}
                    />
                  )}
                  {focusedPopup && (
                    <div
                      aria-hidden="true"
                      className="absolute"
                      style={{
                        left: focusedPopupOwner?.x ?? 0,
                        top: focusedPopupOwner?.y ?? 0,
                        width: focusedPopupOwner?.width ?? screen.width,
                        height: focusedPopupOwner?.height ?? screen.height,
                        zIndex: 10000,
                        background:
                          typeof focusedPopup.config.backdropColor === 'string'
                            ? focusedPopup.config.backdropColor
                            : 'rgba(15, 23, 42, 0.55)',
                      }}
                    />
                  )}
                  {widgetElements}
                  {selectionBounds && selectedIds.length > 1 && !handActive && (
                    <CanvasSelectionBounds bounds={selectionBounds} zoom={zoom} onResizeStart={onMultiResizeStart} />
                  )}
                  {smartGuidesEnabled && (
                    <SmartGuidesOverlay
                      canvasWidth={screen.width}
                      canvasHeight={screen.height}
                      alignmentGuides={gesture.alignmentGuides}
                      distanceGuides={gesture.distanceGuides.length > 0 ? gesture.distanceGuides : altDistanceGuides}
                      activeRotationGuide={activeRotationGuide}
                    />
                  )}
                  {marquee && (
                    <div
                      className="pointer-events-none absolute border border-primary bg-primary/15"
                      style={{
                        left: marquee.x,
                        top: marquee.y,
                        width: marquee.width,
                        height: marquee.height,
                        zIndex: CANVAS_MARQUEE_Z_INDEX,
                      }}
                    />
                  )}
                </div>
                <CollaboratorsOverlay canvasRef={canvasRef} scrollportRef={scrollportRef} zoom={zoom} />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t('designer.canvas.loadingScreen')}</p>
            )}
          </div>
        </div>
      </div>

      <CanvasStatusBar
        screen={screen}
        gridSize={gridSize}
        widgetCount={widgets.length}
        zoom={zoom}
        smartGuides={smartGuidesEnabled}
        showRulers={showRulers}
        onSmartGuidesChange={(enabled) => setPreference('smartGuides', enabled)}
        onRulersChange={(shown) => setPreference('showRulers', shown)}
        onFitToWindow={handleFitToWindow}
        onZoomChange={actions.setZoom}
        commands={commands}
        forcedCount={runtime ? forcedCount : 0}
        onReleaseForced={simulatorOverrides.clear}
      />
      {contextMenu &&
        commands &&
        createPortal(
          <CanvasContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            commands={commands}
            onClose={() => setContextMenu(null)}
            onBulkBinding={onBulkBinding}
            onRepeatForTags={onRepeatForTags}
            onSaveComponent={onSaveComponent}
            leadingSections={tableMenuSections(contextMenu.tableCell)}
          />,
          document.body,
        )}
      {editingLegend && editingLegendWidget && (
        <ChartLegendInlineEditor
          key={`${editingLegend.widgetId}:${editingLegend.seriesId}`}
          widget={editingLegendWidget}
          seriesId={editingLegend.seriesId}
          zoom={zoom}
          onCommit={(series) => actions.updateWidgetConfig(editingLegendWidget.id, { series })}
          onMove={(seriesId) => edit.setEditingLegend({ widgetId: editingLegendWidget.id, seriesId })}
          onClose={() => edit.setEditingLegend(null)}
        />
      )}
      {activeEditingCell && editingTable && (
        <TableCellInlineEditor
          key={`${activeEditingCell.widgetId}:${activeEditingCell.key}`}
          widget={editingTable}
          cellKey={activeEditingCell.key}
          zoom={zoom}
          onCommit={(config) => actions.updateWidget(editingTable.id, { config })}
          onMove={(key) => {
            if (!key) {
              edit.setEditingCell(null)
              return
            }
            actions.selectTableCell(editingTable.id, key)
            // Cells showing a tag are only selected: their value comes from the tag.
            // (Typing only changes text, so the bindings of `editingTable` are current.)
            edit.setEditingCell(
              isTableCellTextEditable(editingTable.config, editingTable.bindings, key, t)
                ? { widgetId: editingTable.id, key }
                : null,
            )
          }}
          onClose={() => edit.setEditingCell(null)}
        />
      )}
    </section>
  )
}
