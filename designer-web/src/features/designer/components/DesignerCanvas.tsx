import { resizeTemplateChildren } from '../utils/template-resize.utils'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  Check,
  CopyPlus,
  Hand,
  Keyboard,
  Languages,
  Magnet,
  Maximize2,
  MousePointer2,
  Minus,
  Plus,
  Redo2,
  Ruler,
  Scan,
  Trash2,
  Undo2,
} from 'lucide-react'
import { createPortal } from 'react-dom'
import { Button } from '@/common/components/ui/button'
import { Switch } from '@/common/components/ui/switch'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { cn } from '@/utils/cn'
import i18n from '@/i18n/config'
import type { ProjectGlossaryTerm, ProjectLanguage } from '@/features/projects/types'
import { useProjectGlossary } from '@/features/projects/hooks'
import { applyGlossaryToWidgets } from '@/features/projects/utils'
import { useShallow } from 'zustand/react/shallow'
import { useStableCallback } from '@/hooks/useStableCallback'
import { useSimulatorOverrides, useSimulatorTagValues } from '../hooks/useSimulatorValues'
import type { DesignerCommands } from '../hooks/useDesignerCommands'
import { CANVAS_MARQUEE_Z_INDEX, MAX_ZOOM, MIN_ZOOM } from '../constants'
import { useDesignerPreferences } from '../stores/designer-preferences.store'
import { bindTag, createWidgetFromTag, parseTagDragPayload, type TagSummary } from '../utils/binding.utils'
import { layoutItemPatchForResize, readAutoLayout } from '../utils/auto-layout.utils'
import { widgetResizeRules } from '../utils/widget-resize.utils'
import { boundsOf, topLevelSelection, topZIndex } from '../utils/widget-arrange.utils'
import { formatShortcut } from '../utils/shortcut.utils'
import { snapValue } from '../utils/precision.utils'
import { registerCanvasElement, trackCanvasPointer } from '../utils/canvas-pointer.utils'
import { useDesignerActions, useDesignerStore } from '../stores/designer.store'
import { selectSelectedCell } from '../stores/designer.selectors'
import { withDescendantIds } from '../stores/designer.reducer'
import { isTableWidget, tableCellKeyAt, tableColumnResizeAt } from '../utils/table-cell.utils'
import { tableCellMenuSections } from '../utils/table-cell-menu.utils'
import { isTableCellTextEditable, withColumnWidth, type TableColumnRef } from '@/features/widgets/utils/tag-table.utils'
import { TableCellInlineEditor } from './TableCellInlineEditor'
import { ChartLegendInlineEditor } from './ChartLegendInlineEditor'
import { FOCUS_CHART_SERIES_EVENT } from '@/features/widgets/utils/chart-series.utils'
import {
  calculateDistanceGuides,
  calculateSmartResize,
  calculateSmartSnap,
  type AlignmentGuide,
  type DistanceGuide,
} from '../utils/smart-guides.utils'
import type { ActiveRotationGuideState } from './SmartGuidesOverlay'
import { DESIGNER_TAG_MIME, DESIGNER_WIDGET_MIME } from '../constants/palette.constants'
import { FOCUS_TEXT_TEMPLATE_EVENT } from '../constants/text-template.constants'
import { getTextTemplate } from '@/features/widgets/utils/text-template'
import { extractImageFiles, uploadAndCreateImageWidgets } from '../utils/designer-image.utils'
import { placeModelFiles } from '../utils/designer-model.utils'
import { extractModelFiles } from '@/features/widgets/utils/model-3d.utils'
import { useThemeStore } from '@/providers/theme'
import type { PalettePointerDrop } from './DesignerSidebar'
import { CanvasContextMenu } from './CanvasContextMenu'
import { CanvasRulers, RULER_SIZE } from './CanvasRulers'
import { RESIZE_HANDLES } from '../constants/resize-handles.constants'
import { CanvasWidget, type ResizeHandle } from './CanvasWidget'
import { SmartGuidesOverlay } from './SmartGuidesOverlay'
import { MasterScreenUnderlay } from './MasterScreenUnderlay'
import { CollaboratorsOverlay } from './CollaboratorsOverlay'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import type { TagValueSnapshot } from '@/features/tags/types'

interface WidgetDropPayload {
  type?: string
  label?: string
  name?: string
  defaultSize?: { width?: number; height?: number }
  defaultConfig?: Record<string, unknown>
  defaultVisible?: boolean
  symbolId?: string
}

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

interface Interaction {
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
interface GesturePrep {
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

function prepareGesture(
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

const isContainerType = (type?: string) => {
  const t = (type || '').toUpperCase()
  return t === 'GROUP' || t === 'FRAME' || t === 'PANEL' || t === 'CONTAINER' || t === 'POPUP'
}

function findPopupOwnerId(widget: DesignerWidget, widgetsById: ReadonlyMap<string, DesignerWidget>): string | null {
  let current: DesignerWidget | undefined = widget
  const visited = new Set<string>()
  while (current && !visited.has(current.id)) {
    visited.add(current.id)
    if (current.type.toUpperCase() === 'POPUP') return current.id
    current = current.parentWidgetId ? widgetsById.get(current.parentWidgetId) : undefined
  }
  return null
}

function applyInteractionStyles(interaction: Interaction) {
  if (interaction.kind === 'resize') {
    if (interaction.affected.length > 1) {
      const selectionEl = interaction.elements.get('__selection__')
      if (selectionEl) {
        selectionEl.style.left = `${interaction.x}px`
        selectionEl.style.top = `${interaction.y}px`
        selectionEl.style.width = `${interaction.width}px`
        selectionEl.style.height = `${interaction.height}px`
      }
      for (const [id, element] of interaction.elements) {
        if (id === '__selection__') continue
        const pos = interaction.positions[id]
        if (!pos) continue
        element.style.left = `${pos.x}px`
        element.style.top = `${pos.y}px`
        if (pos.width !== undefined) element.style.width = `${pos.width}px`
        if (pos.height !== undefined) element.style.height = `${pos.height}px`
      }
      return
    }
    const element = interaction.elements.get(interaction.id)
    if (!element) return
    element.style.left = `${interaction.x}px`
    element.style.top = `${interaction.y}px`
    element.style.width = `${interaction.width}px`
    element.style.height = `${interaction.height}px`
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
      if (!child) continue
      child.style.left = `${widget.x}px`
      child.style.top = `${widget.y}px`
      child.style.width = `${widget.width}px`
      child.style.height = `${widget.height}px`
    }
    return
  }
  for (const [id, element] of interaction.elements) {
    const position = interaction.positions[id]
    if (!position) continue
    element.style.left = `${position.x}px`
    element.style.top = `${position.y}px`
  }
}

/** Puts the wrappers back where React last rendered them. */
function restoreInteractionStyles(interaction: Interaction) {
  if (interaction.kind === 'resize') {
    if (interaction.affected.length > 1) {
      const selectionEl = interaction.elements.get('__selection__')
      if (selectionEl) {
        selectionEl.style.left = `${interaction.startX}px`
        selectionEl.style.top = `${interaction.startY}px`
        selectionEl.style.width = `${interaction.startWidth}px`
        selectionEl.style.height = `${interaction.startHeight}px`
      }
      for (const item of interaction.affected) {
        const element = interaction.elements.get(item.id)
        if (!element) continue
        element.style.left = `${item.x}px`
        element.style.top = `${item.y}px`
        if (item.width !== undefined) element.style.width = `${item.width}px`
        if (item.height !== undefined) element.style.height = `${item.height}px`
      }
      return
    }
    const element = interaction.elements.get(interaction.id)
    if (!element) return
    element.style.left = `${interaction.startX}px`
    element.style.top = `${interaction.startY}px`
    element.style.width = `${interaction.startWidth}px`
    element.style.height = `${interaction.startHeight}px`
    for (const widget of interaction.prep.source) {
      if (widget.id === interaction.id) continue
      const child = interaction.elements.get(widget.id)
      if (!child) continue
      child.style.left = `${widget.x}px`
      child.style.top = `${widget.y}px`
      child.style.width = `${widget.width}px`
      child.style.height = `${widget.height}px`
    }
    return
  }
  for (const item of interaction.affected) {
    const element = interaction.elements.get(item.id)
    if (!element) continue
    element.style.left = `${item.x}px`
    element.style.top = `${item.y}px`
  }
}

function sameGuide<T extends object>(left: T, right: T): boolean {
  const keys = Object.keys(left) as Array<keyof T>
  return keys.length === Object.keys(right).length && keys.every((key) => Object.is(left[key], right[key]))
}

/** Guides are recomputed every drag frame; equal lists keep the previous state so nothing re-renders. */
function sameGuides<T extends object>(left: readonly T[], right: readonly T[]): boolean {
  return (
    left === right || (left.length === right.length && left.every((guide, index) => sameGuide(guide, right[index])))
  )
}

/** A second tap on the same widget within 400 ms counts as a double-click (touch has no `detail === 2`). */
function isRepeatTap(lastTap: { widgetId: string; time: number } | null, widgetId: string): boolean {
  return lastTap !== null && lastTap.widgetId === widgetId && Date.now() - lastTap.time < 400
}

function clearStageTransform(stage: HTMLElement | null) {
  if (!stage) return
  stage.style.transform = ''
  stage.style.transformOrigin = ''
  stage.style.willChange = ''
}

/** Scrolls so that canvas point (canvasX, canvasY) lands on client point (clientX, clientY). */
function scrollToAnchor(scrollport: HTMLElement, canvas: HTMLElement, anchor: ZoomAnchor, zoom: number) {
  const canvasRect = canvas.getBoundingClientRect()
  scrollport.scrollLeft += canvasRect.left + anchor.canvasX * zoom - anchor.clientX
  scrollport.scrollTop += canvasRect.top + anchor.canvasY * zoom - anchor.clientY
}

function clampToOwner(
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

interface ContextMenuState {
  x: number
  y: number
  /** Right-clicked table cell: the menu starts with its row/column actions. */
  tableCell?: { widgetId: string; key: string }
}

interface PanState {
  pointerId: number
  startX: number
  startY: number
  scrollLeft: number
  scrollTop: number
  hasMoved: boolean
  clearSelectionOnClick: boolean
}

type CanvasTool = 'pointer' | 'hand'

interface MarqueeState {
  pointerId: number
  targetWidgetId?: string | null
  startX: number
  startY: number
  x: number
  y: number
  width: number
  height: number
  initialSelection: string[]
  additive: boolean
  /** Canvas position when the marquee started; the canvas cannot move while it is active. */
  canvasLeft: number
  canvasTop: number
}

interface ZoomAnchor {
  clientX: number
  clientY: number
  canvasX: number
  canvasY: number
}

/**
 * Two-finger pan/zoom. During the gesture only a CSS transform on the stage
 * changes (compositor work, no React render or layout); zoom and scroll are
 * committed once when a finger lifts.
 */
interface PinchState {
  touchIds: [number, number]
  initialDistance: number
  initialZoom: number
  zooming: boolean
  /** Canvas-space point under the fingers' midpoint when the gesture started. */
  anchorX: number
  anchorY: number
  /** Untransformed client position of the canvas when the gesture started. */
  startLeft: number
  startTop: number
  /** Scroll geometry that bounds where the canvas can be after the commit. */
  scrollportLeft: number
  scrollportTop: number
  viewportWidth: number
  viewportHeight: number
  gutterX: number
  gutterY: number
  screenWidth: number
  screenHeight: number
  /** Latest gesture result: zoom and the canvas client position. */
  zoom: number
  left: number
  top: number
  latest: { x1: number; y1: number; x2: number; y2: number } | null
  frame: number | null
}

const CANVAS_HORIZONTAL_GUTTER = 384
const CANVAS_VERTICAL_GUTTER = 192
const MIN_WIDGET_SIZE = 20
/** Above this many widgets, off-screen widgets skip rendering work (see CanvasWidget `cull`). */
const CULL_WIDGET_THRESHOLD = 150
/** Relative change of finger distance before a two-finger pan also zooms. */
const PINCH_ZOOM_DEAD_ZONE = 0.04
/** Marquees smaller than this on both axes are treated as a tap. */
const MARQUEE_TAP_SIZE = 3
/** Client pixels a pointer must travel before a widget starts to move or resize. */
const TOUCH_DRAG_THRESHOLD = 6
const POINTER_DRAG_THRESHOLD = 3
const NO_ALIGNMENT_GUIDES: AlignmentGuide[] = []
const NO_DISTANCE_GUIDES: DistanceGuide[] = []
const NO_GLOSSARY: ProjectGlossaryTerm[] = []

/** Series id of the chart legend item under the pointer, if any. */
function chartLegendSeriesAt(event: { target: EventTarget | null }): string | undefined {
  const target = event.target instanceof Element ? event.target : null
  return target?.closest('[data-chart-legend-item]')?.getAttribute('data-chart-legend-item') ?? undefined
}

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
  const selectedIdSet = useMemo(() => new Set(state.selectedIds), [state.selectedIds])
  const selectionBounds = useMemo(
    () => boundsOf(state.widgets.filter((widget) => selectedIdSet.has(widget.id))),
    [selectedIdSet, state.widgets],
  )
  const canvasRef = useRef<HTMLDivElement>(null)
  // Pastes land under the mouse: the canvas is what its pointer position maps to. Re-registered each render in case the element changed.
  useEffect(() => {
    registerCanvasElement(canvasRef.current)
    return () => registerCanvasElement(null)
  })
  /** Zoom-sized box around the canvas; receives the transient pinch transform. */
  const stageRef = useRef<HTMLDivElement>(null)
  const scrollportRef = useRef<HTMLDivElement>(null)
  const interactionRef = useRef<Interaction | null>(null)
  const panRef = useRef<PanState | null>(null)
  const marqueeRef = useRef<MarqueeState | null>(null)
  const marqueeFrameRef = useRef<number | null>(null)
  const zoomAnchorRef = useRef<ZoomAnchor | null>(null)
  const pinchRef = useRef<PinchState | null>(null)
  /** Set when a pinch commits a new zoom; the zoom layout effect then drops the stage transform. */
  const pinchCommitRef = useRef(false)
  const processedPaletteDropRef = useRef<number | null>(null)
  const zoomRef = useRef(state.zoom)
  const lastWidgetTapRef = useRef<{ widgetId: string; time: number } | null>(null)
  const lastDblClickHandledRef = useRef<{ widgetId: string; time: number } | null>(null)
  const [interaction, setInteraction] = useState<Interaction | null>(null)
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null)
  const [editingWidgetId, setEditingWidgetId] = useState<string | null>(null)
  /** Table cell whose text is typed on the canvas (double-click); only while that cell stays selected. */
  const [editingCell, setEditingCell] = useState<{ widgetId: string; key: string } | null>(null)
  const activeEditingCell =
    editingCell && selectedCell?.widgetId === editingCell.widgetId && selectedCell.key === editingCell.key
      ? editingCell
      : null
  const editingTable = activeEditingCell
    ? state.widgets.find((widget) => widget.id === activeEditingCell.widgetId)
    : undefined
  /** Chart legend item renamed on the canvas (double-click on the legend). */
  const [editingLegend, setEditingLegend] = useState<{ widgetId: string; seriesId: string } | null>(null)
  const editingLegendWidget = editingLegend
    ? state.widgets.find((widget) => widget.id === editingLegend.widgetId)
    : undefined

  /** Row/column actions of a right-clicked table cell (first sections of the context menu). */
  const tableMenuSections = (cell: ContextMenuState['tableCell']) => {
    const widget = cell ? state.widgets.find((item) => item.id === cell.widgetId) : undefined
    if (!cell || !widget) return undefined
    return tableCellMenuSections(widget, cell.key, t, {
      apply: (patch) => actions.updateWidget(widget.id, patch),
      selectCell: (key) => (key ? actions.selectTableCell(widget.id, key) : actions.clearTableCell()),
      editText: () => setEditingCell({ widgetId: widget.id, key: cell.key }),
    })
  }
  const [focusedContainerId, setFocusedContainerId] = useState<string | null>(null)
  const onInlineEditEnd = useCallback(() => {
    actions.endHistoryGroup()
    setEditingWidgetId(null)
  }, [actions])

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (editingWidgetId) {
          onInlineEditEnd()
        }
        if (focusedContainerId) {
          setFocusedContainerId(null)
        }
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [editingWidgetId, focusedContainerId, onInlineEditEnd])

  const [isPanning, setIsPanning] = useState(false)
  const [tool, setTool] = useState<CanvasTool>('pointer')
  const [spacePressed, setSpacePressed] = useState(false)
  const [marquee, setMarquee] = useState<MarqueeState | null>(null)
  const smartGuidesEnabled = useDesignerPreferences((prefs) => prefs.smartGuides)
  const showRulers = useDesignerPreferences((prefs) => prefs.showRulers)
  const setPreference = useDesignerPreferences((prefs) => prefs.setPreference)
  const rememberWidgetType = useDesignerPreferences((prefs) => prefs.rememberWidgetType)
  const [activeAlignmentGuides, setActiveAlignmentGuides] = useState<AlignmentGuide[]>(NO_ALIGNMENT_GUIDES)
  const [activeDistanceGuides, setActiveDistanceGuides] = useState<DistanceGuide[]>(NO_DISTANCE_GUIDES)
  const [activeRotationGuide, setActiveRotationGuide] = useState<ActiveRotationGuideState | null>(null)
  const [altPressed, setAltPressed] = useState(false)
  const [hoveredWidgetId, setHoveredWidgetId] = useState<string | null>(null)
  const screen = state.screen
  const screenId = screen?.id
  // Derived once per widget list instead of walking ancestors for every widget on every render.
  const popupOwnerIds = useMemo(() => {
    const widgetsById = new Map(state.widgets.map((widget) => [widget.id, widget]))
    return new Map(state.widgets.map((widget) => [widget.id, findPopupOwnerId(widget, widgetsById)]))
  }, [state.widgets])
  // `{t.key}` glossary tokens show their text in the language being edited. Only the
  // rendered copies change; the stored widgets keep the tokens, so saving does not bake them in.
  const glossary = useProjectGlossary(screen?.projectId).data ?? NO_GLOSSARY
  const defaultLocale =
    projectLanguages?.find((language) => language.isDefault)?.locale ?? projectLanguages?.[0]?.locale
  const displayWidgets = useMemo(
    () =>
      locale && defaultLocale ? applyGlossaryToWidgets(state.widgets, glossary, locale, defaultLocale) : state.widgets,
    [defaultLocale, glossary, locale, state.widgets],
  )
  const displayWidgetsById = useMemo(
    () => new Map(displayWidgets.map((widget) => [widget.id, widget])),
    [displayWidgets],
  )
  // Popups always render visible on the canvas; a stable copy keeps WidgetRenderer's memo effective.
  const shownPopups = useMemo(
    () =>
      new Map(
        displayWidgets
          .filter((widget) => widget.type.toUpperCase() === 'POPUP')
          .map((widget) => [widget.id, { ...widget, visible: true }]),
      ),
    [displayWidgets],
  )
  const focusedPopupId = useMemo(() => {
    for (const selectedId of state.selectedIds) {
      const popupId = popupOwnerIds.get(selectedId)
      if (popupId) return popupId
    }
    return null
  }, [popupOwnerIds, state.selectedIds])
  const focusedPopup = focusedPopupId ? state.widgets.find((widget) => widget.id === focusedPopupId) : undefined
  const focusedPopupOwner = focusedPopup?.parentWidgetId
    ? state.widgets.find((widget) => widget.id === focusedPopup.parentWidgetId)
    : undefined

  const effectiveGridColor = useMemo(() => {
    const c = (gridColor || '#94a3b8').trim()
    if (/^#[0-9a-fA-F]{6}$/.test(c)) {
      return `${c}26`
    }
    return c
  }, [gridColor])

  useLayoutEffect(() => {
    const scrollport = scrollportRef.current
    const canvas = canvasRef.current
    if (!screenId || !scrollport || !canvas) return

    const frame = window.requestAnimationFrame(() => {
      const viewportRect = scrollport.getBoundingClientRect()
      const canvasRect = canvas.getBoundingClientRect()
      scrollport.scrollLeft += canvasRect.left - viewportRect.left + canvasRect.width / 2 - scrollport.clientWidth / 2
      scrollport.scrollTop += canvasRect.top - viewportRect.top + canvasRect.height / 2 - scrollport.clientHeight / 2
    })

    return () => window.cancelAnimationFrame(frame)
  }, [screenId])

  useLayoutEffect(() => {
    // Synced before paint, so gesture handlers never read a stale zoom.
    zoomRef.current = state.zoom
    if (pinchCommitRef.current) {
      // The new zoom is laid out now; drop the transient pinch transform in the same frame.
      pinchCommitRef.current = false
      clearStageTransform(stageRef.current)
    }
    const anchor = zoomAnchorRef.current
    const scrollport = scrollportRef.current
    const canvas = canvasRef.current
    if (!anchor || !scrollport || !canvas) return

    scrollToAnchor(scrollport, canvas, anchor, state.zoom)
    zoomAnchorRef.current = null
  }, [state.zoom])

  const shouldCenterRef = useRef(false)

  const centerCanvas = useCallback(() => {
    const scrollport = scrollportRef.current
    const canvas = canvasRef.current
    if (!scrollport || !canvas) return

    const viewportRect = scrollport.getBoundingClientRect()
    const canvasRect = canvas.getBoundingClientRect()
    scrollport.scrollLeft += canvasRect.left - viewportRect.left + canvasRect.width / 2 - scrollport.clientWidth / 2
    scrollport.scrollTop += canvasRect.top - viewportRect.top + canvasRect.height / 2 - scrollport.clientHeight / 2
  }, [])

  const fitToWindow = useCallback(
    (maxZoom: number) => {
      const scrollport = scrollportRef.current
      if (!scrollport || !screen?.width || !screen?.height) return

      const PADDING = 48
      const availableWidth = Math.max(100, scrollport.clientWidth - PADDING)
      const availableHeight = Math.max(100, scrollport.clientHeight - PADDING)
      const fitZoom = Math.min(availableWidth / screen.width, availableHeight / screen.height)
      const targetZoom = Math.min(maxZoom, Math.max(MIN_ZOOM, Math.round(fitZoom * 100) / 100))

      zoomAnchorRef.current = null
      shouldCenterRef.current = true
      actions.setZoom(targetZoom)

      if (targetZoom === state.zoom) {
        centerCanvas()
        window.requestAnimationFrame(() => {
          centerCanvas()
        })
      }
    },
    [actions, centerCanvas, screen, state.zoom],
  )

  const handleFitToWindow = useCallback(() => fitToWindow(MAX_ZOOM), [fitToWindow])

  const fitToWindowRef = useRef(handleFitToWindow)
  useEffect(() => {
    fitToWindowRef.current = handleFitToWindow
  }, [handleFitToWindow])

  useLayoutEffect(() => {
    if (!shouldCenterRef.current) return
    shouldCenterRef.current = false
    centerCanvas()
    const frame = window.requestAnimationFrame(() => {
      centerCanvas()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [centerCanvas, state.zoom])

  const zoomToWidget = useCallback(
    (widgetId: string) => {
      const scrollport = scrollportRef.current
      const canvas = canvasRef.current
      if (!scrollport || !canvas) return

      const target = state.widgets.find((w) => w.id === widgetId)
      if (!target) return

      const targetCenterX = target.x + target.width / 2
      const targetCenterY = target.y + target.height / 2

      const PADDING = 120
      const availableWidth = Math.max(100, scrollport.clientWidth - PADDING)
      const availableHeight = Math.max(100, scrollport.clientHeight - PADDING)
      const fitZoom = Math.min(
        availableWidth / Math.max(target.width, 24),
        availableHeight / Math.max(target.height, 24),
      )

      const targetZoom = Math.min(
        Math.max(1, state.zoom),
        Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(fitZoom * 100) / 100)),
      )

      const viewportRect = scrollport.getBoundingClientRect()
      const anchor: ZoomAnchor = {
        canvasX: targetCenterX,
        canvasY: targetCenterY,
        clientX: viewportRect.left + scrollport.clientWidth / 2,
        clientY: viewportRect.top + scrollport.clientHeight / 2,
      }

      if (targetZoom !== state.zoom) {
        zoomAnchorRef.current = anchor
        actions.setZoom(targetZoom)
      } else {
        scrollToAnchor(scrollport, canvas, anchor, state.zoom)
        window.requestAnimationFrame(() => {
          scrollToAnchor(scrollport, canvas, anchor, state.zoom)
        })
      }
    },
    [actions, state.widgets, state.zoom],
  )

  const processedZoomTargetRef = useRef<number | null>(null)
  useEffect(() => {
    if (!zoomTarget || processedZoomTargetRef.current === zoomTarget.id) return
    processedZoomTargetRef.current = zoomTarget.id
    zoomToWidget(zoomTarget.widgetId)
  }, [zoomTarget, zoomToWidget])

  // A screen opens fitted to the viewport (never above 100%) so its edges are not cut off.
  // Runs once per screen; a requested zoom-to-widget takes precedence.
  const initialFitScreenIdRef = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (!screenId || initialFitScreenIdRef.current === screenId) return
    if (!scrollportRef.current?.clientWidth) return
    initialFitScreenIdRef.current = screenId
    if (!zoomTarget) fitToWindow(1)
  }, [fitToWindow, screenId, zoomTarget])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Alt') setAltPressed(true)
      const target = event.target
      const editable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      if (editable || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.code === 'Space') {
        event.preventDefault()
        setSpacePressed(true)
      } else if (event.key.toLowerCase() === 'v') {
        setTool('pointer')
      } else if (event.key.toLowerCase() === 'h') {
        setTool('hand')
      } else if (event.shiftKey && (event.key === '!' || event.key === '1' || event.code === 'Digit1')) {
        event.preventDefault()
        fitToWindowRef.current()
      }
    }
    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.key === 'Alt') setAltPressed(false)
      if (event.code === 'Space') setSpacePressed(false)
    }
    const handleBlur = () => {
      setAltPressed(false)
      setSpacePressed(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleBlur)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleBlur)
    }
  }, [])

  const altDistanceGuides = useMemo(() => {
    if (!smartGuidesEnabled || !altPressed || interaction || state.selectedIds.length !== 1 || !screen) {
      return []
    }
    const selectedWidget = state.widgets.find((widget) => widget.id === state.selectedIds[0])
    if (!selectedWidget) return []

    if (hoveredWidgetId && hoveredWidgetId !== selectedWidget.id) {
      const target = state.widgets.find((widget) => widget.id === hoveredWidgetId)
      if (target) {
        return calculateDistanceGuides({
          subject: selectedWidget,
          targets: [target],
          canvasWidth: screen.width,
          canvasHeight: screen.height,
        })
      }
    }

    const otherWidgets = state.widgets.filter((widget) => widget.id !== selectedWidget.id && widget.visible !== false)
    return calculateDistanceGuides({
      subject: selectedWidget,
      targets: otherWidgets,
      canvasWidth: screen.width,
      canvasHeight: screen.height,
    })
  }, [altPressed, hoveredWidgetId, interaction, screen, smartGuidesEnabled, state.selectedIds, state.widgets])

  useEffect(() => {
    let frame: number | null = null
    let pendingEvent: PointerEvent | null = null
    const handleMove = (event: PointerEvent) => {
      // No frame is scheduled for pointers that are not dragging a widget.
      const current = interactionRef.current
      if (!current || current.pointerId !== event.pointerId) return
      pendingEvent = event
      if (frame !== null) return
      frame = window.requestAnimationFrame(() => {
        frame = null
        const nextEvent = pendingEvent
        pendingEvent = null
        if (nextEvent) processMove(nextEvent)
      })
    }
    const showGuides = (alignment: AlignmentGuide[], distance: DistanceGuide[]) => {
      setActiveAlignmentGuides((previous) => (sameGuides(previous, alignment) ? previous : alignment))
      setActiveDistanceGuides((previous) => (sameGuides(previous, distance) ? previous : distance))
    }
    const processMove = (event: PointerEvent) => {
      const current = interactionRef.current
      if (!current || current.pointerId !== event.pointerId) return
      // Finger jitter during a tap must not nudge (and grid-snap) the widget.
      if (
        !current.started &&
        Math.hypot(event.clientX - current.startClientX, event.clientY - current.startClientY) <
          (event.pointerType === 'touch' ? TOUCH_DRAG_THRESHOLD : POINTER_DRAG_THRESHOLD)
      )
        return
      const dx = (event.clientX - current.startClientX) / state.zoom
      const dy = (event.clientY - current.startClientY) / state.zoom
      // The document changed during the gesture (e.g. a remote reload): derive again.
      const prep = current.prep.source === state.widgets ? current.prep : prepareGesture(current, state.widgets)

      let next: Interaction
      if (current.kind === 'move') {
        const rawX = current.startX + dx
        const rawY = current.startY + dy
        if (smartGuidesEnabled && screen) {
          const snapResult = calculateSmartSnap({
            dragged: { x: rawX, y: rawY, width: current.width, height: current.height },
            targets: prep.targets,
            canvasWidth: screen.width,
            canvasHeight: screen.height,
            snapToGrid: state.snapToGrid,
            gridSize: state.gridSize,
          })
          next = { ...current, x: snapResult.x, y: snapResult.y }
          showGuides(snapResult.alignmentGuides, snapResult.distanceGuides)
        } else {
          const snap = (value: number) => snapValue(value, state.snapToGrid, state.gridSize)
          next = { ...current, x: snap(rawX), y: snap(rawY) }
          showGuides(NO_ALIGNMENT_GUIDES, NO_DISTANCE_GUIDES)
        }
      } else if (current.aspectRatio) {
        next = resizeKeepingRatio(current, current.aspectRatio, dx, dy, (value) =>
          snapValue(value, state.snapToGrid, state.gridSize),
        )
        showGuides(NO_ALIGNMENT_GUIDES, NO_DISTANCE_GUIDES)
      } else {
        if (smartGuidesEnabled && screen) {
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
            snapToGrid: state.snapToGrid,
            gridSize: state.gridSize,
          })
          next = {
            ...current,
            x: resizeResult.x,
            y: resizeResult.y,
            width: resizeResult.width,
            height: resizeResult.height,
          }
          showGuides(resizeResult.alignmentGuides, NO_DISTANCE_GUIDES)
        } else {
          const snap = (value: number) => snapValue(value, state.snapToGrid, state.gridSize)
          next = resizeFromHandle(current, dx, dy, snap)
          showGuides(NO_ALIGNMENT_GUIDES, NO_DISTANCE_GUIDES)
        }
      }

      if (current.kind === 'resize') {
        if (current.affected.length > 1) {
          if (screen) {
            const right = Math.min(next.x + next.width, screen.width)
            const bottom = Math.min(next.y + next.height, screen.height)
            next.x = Math.max(next.x, 0)
            next.y = Math.max(next.y, 0)
            next.width = Math.round(Math.max(MIN_WIDGET_SIZE, right - next.x) * 10) / 10
            next.height = Math.round(Math.max(MIN_WIDGET_SIZE, bottom - next.y) * 10) / 10
          }
          const scaleX = current.startWidth > 0 ? next.width / current.startWidth : 1
          const scaleY = current.startHeight > 0 ? next.height / current.startHeight : 1
          next.positions = Object.fromEntries(
            current.affected.map((item) => {
              const origW = item.width ?? MIN_WIDGET_SIZE
              const origH = item.height ?? MIN_WIDGET_SIZE
              const newW = Math.round(Math.max(MIN_WIDGET_SIZE, origW * scaleX) * 10) / 10
              const newH = Math.round(Math.max(MIN_WIDGET_SIZE, origH * scaleY) * 10) / 10
              const newX = Math.round((next.x + (item.x - current.startX) * scaleX) * 10) / 10
              const newY = Math.round((next.y + (item.y - current.startY) * scaleY) * 10) / 10
              return [item.id, { x: newX, y: newY, width: newW, height: newH }]
            }),
          )
        } else {
          const resized = prep.subject
          const parent = prep.parent
          if (parent) {
            const right = Math.min(next.x + next.width, parent.x + parent.width)
            const bottom = Math.min(next.y + next.height, parent.y + parent.height)
            next.x = Math.max(next.x, parent.x)
            next.y = Math.max(next.y, parent.y)
            next.width = Math.round((right - next.x) * 10) / 10
            next.height = Math.round((bottom - next.y) * 10) / 10
          } else if (screen) {
            const right = Math.min(next.x + next.width, screen.width)
            const bottom = Math.min(next.y + next.height, screen.height)
            next.x = Math.max(next.x, 0)
            next.y = Math.max(next.y, 0)
            next.width = Math.round((right - next.x) * 10) / 10
            next.height = Math.round((bottom - next.y) * 10) / 10
          }
          if (prep.childBounds) {
            const resizedRight = next.x + next.width
            const resizedBottom = next.y + next.height
            next.x = Math.min(next.x, prep.childBounds.left)
            next.y = Math.min(next.y, prep.childBounds.top)
            next.width = Math.round((Math.max(resizedRight, prep.childBounds.right) - next.x) * 10) / 10
            next.height = Math.round((Math.max(resizedBottom, prep.childBounds.bottom) - next.y) * 10) / 10
          }
          if (resized?.type.toUpperCase() === 'POPUP' && screen) {
            const owner = parent ?? { x: 0, y: 0, width: screen.width, height: screen.height }
            next = { ...next, ...clampToOwner(next, owner) }
          }
        }
      }
      if (current.kind === 'move') {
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
        next.x = Math.round((current.startX + appliedDx) * 10) / 10
        next.y = Math.round((current.startY + appliedDy) * 10) / 10
        next.positions = Object.fromEntries(
          current.affected.map((item) => [
            item.id,
            { x: Math.round((item.x + appliedDx) * 10) / 10, y: Math.round((item.y + appliedDy) * 10) / 10 },
          ]),
        )
      }
      next.started = true
      next.prep = prep
      interactionRef.current = next
      applyInteractionStyles(next)
    }
    const cancelPendingFrame = () => {
      if (frame !== null) window.cancelAnimationFrame(frame)
      frame = null
      pendingEvent = null
    }
    const clearInteraction = (current: Interaction) => {
      if (current.captureTarget.hasPointerCapture(current.pointerId)) {
        current.captureTarget.releasePointerCapture(current.pointerId)
      }
      interactionRef.current = null
      setInteraction(null)
      setActiveAlignmentGuides(NO_ALIGNMENT_GUIDES)
      setActiveDistanceGuides(NO_DISTANCE_GUIDES)
    }
    const handleUp = (event: PointerEvent) => {
      const pending = interactionRef.current
      if (!pending || pending.pointerId !== event.pointerId) return
      cancelPendingFrame()
      // The release point can be newer than the last processed frame.
      if (pending.started) processMove(event)
      const current = interactionRef.current ?? pending
      // Hand the geometry back to React. The commit below renders the final
      // geometry before the next paint; a rejected commit shows the original.
      restoreInteractionStyles(current)
      if (current.kind === 'move') {
        const moved = current.affected.some((item) => {
          const position = current.positions[item.id]
          return Boolean(position) && (position.x !== item.x || position.y !== item.y)
        })
        // A tap only selects: no history entry, no autosave.
        if (moved) {
          lastWidgetTapRef.current = null
          const movedWidgets = state.widgets.map((widget) =>
            current.positions[widget.id] ? { ...widget, ...current.positions[widget.id] } : widget,
          )
          // Every dropped widget (not only the pressed one) joins the container it lands in, or
          // leaves its container when dropped outside, so cards keep everything drawn on them.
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
          actions.replaceWidgets(movedWidgets)
        } else {
          if (current.id && current.id !== '__selection__') {
            lastWidgetTapRef.current = { widgetId: current.id, time: Date.now() }
          }
          if (current.collapseSelectionOnTap) {
            actions.select([current.id])
          }
          if (current.tapCellKey) actions.selectTableCell(current.id, current.tapCellKey)
          else if (current.tapCellKey === null) actions.clearTableCell()
        }
      } else if (
        current.x !== current.startX ||
        current.y !== current.startY ||
        current.width !== current.startWidth ||
        current.height !== current.startHeight
      ) {
        lastWidgetTapRef.current = null
        if (current.affected.length > 1) {
          const widgetsById = new Map(state.widgets.map((w) => [w.id, w]))
          const patches = current.affected.flatMap((item) => {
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
          if (patches.length > 0) actions.applyChanges({ patches })
        } else {
          const geometry = { x: current.x, y: current.y, width: current.width, height: current.height }
          const resized = state.widgets.find((widget) => widget.id === current.id)
          const resizedParent = resized?.parentWidgetId
            ? state.widgets.find((widget) => widget.id === resized.parentWidgetId)
            : undefined
          // A `fill` axis resized by hand becomes fixed, otherwise the auto layout would undo it.
          const layoutPatch = resized ? layoutItemPatchForResize(resized, resizedParent, geometry) : null
          if (layoutPatch) actions.applyChanges({ patches: [{ id: current.id, patch: geometry, config: layoutPatch }] })
          else actions.updateWidget(current.id, geometry)
        }
      }
      clearInteraction(current)
    }
    const handleCancel = (event: PointerEvent) => {
      const current = interactionRef.current
      if (!current || current.pointerId !== event.pointerId) return
      cancelPendingFrame()
      restoreInteractionStyles(current)
      clearInteraction(current)
    }
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    window.addEventListener('pointercancel', handleCancel)
    return () => {
      cancelPendingFrame()
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
      window.removeEventListener('pointercancel', handleCancel)
    }
  }, [actions, screen, smartGuidesEnabled, state.gridSize, state.snapToGrid, state.widgets, state.zoom])

  useEffect(() => {
    if (!contextMenu) return
    const close = () => setContextMenu(null)
    const handleKey = (event: KeyboardEvent) => event.key === 'Escape' && close()
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', handleKey)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', handleKey)
    }
  }, [contextMenu])

  function beginInteraction(
    event: ReactPointerEvent,
    widget: (typeof state.widgets)[number],
    kind: Interaction['kind'],
    resizeHandle?: ResizeHandle,
    tapCellKey?: string | null,
  ) {
    // Only the first finger drives widgets; a second finger belongs to the pinch.
    if (!event.isPrimary || pinchRef.current) return
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    const alreadySelected = state.selectedIds.includes(widget.id)
    if (event.shiftKey && alreadySelected && kind === 'move') {
      // Shift+click on a selected widget removes it from the selection.
      actions.select(state.selectedIds.filter((id) => id !== widget.id))
      return
    }
    // Pressing a widget of the selection keeps the selection, so the whole selection can be dragged.
    if (!alreadySelected || event.shiftKey) actions.select([widget.id], event.shiftKey)
    onWidgetSelect?.(widget.id)
    if (widget.locked) return
    event.currentTarget.setPointerCapture(event.pointerId)
    // Dragging a widget of a multi-selection moves the whole selection.
    const movingIds =
      kind === 'move' && state.selectedIds.length > 1 && state.selectedIds.includes(widget.id)
        ? state.selectedIds
        : [widget.id]
    // Children follow their card/group — for every moved container, not only the pressed one.
    const descendantIds = withDescendantIds(state.widgets, kind === 'move' ? movingIds : [widget.id])
    const affectedWidgets = kind === 'move' ? state.widgets.filter((item) => descendantIds.has(item.id)) : [widget]
    const affectedIds = new Set(affectedWidgets.map((item) => item.id))
    if (kind === 'resize' && (widget.config.scaleTemplateChildren === true || widget.config.layoutTemplateKey)) {
      for (const id of descendantIds) affectedIds.add(id)
    }
    const elements = new Map<string, HTMLElement>()
    canvasRef.current?.querySelectorAll<HTMLElement>(':scope > [data-widget-id]').forEach((element) => {
      const id = element.dataset.widgetId
      if (id && affectedIds.has(id)) elements.set(id, element)
    })
    const affected = affectedWidgets.map((item) => ({ id: item.id, x: item.x, y: item.y }))
    const next: Interaction = {
      id: widget.id,
      pointerId: event.pointerId,
      captureTarget: event.currentTarget,
      kind,
      resizeHandle,
      ...(kind === 'resize' ? resizeRulesOf(widget) : {}),
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: widget.x,
      startY: widget.y,
      startWidth: widget.width,
      startHeight: widget.height,
      x: widget.x,
      y: widget.y,
      width: widget.width,
      height: widget.height,
      affected,
      positions: Object.fromEntries(affectedWidgets.map((item) => [item.id, { x: item.x, y: item.y }])),
      elements,
      started: false,
      collapseSelectionOnTap: alreadySelected && !event.shiftKey && state.selectedIds.length > 1,
      tapCellKey: event.shiftKey ? undefined : tapCellKey,
      prep: prepareGesture({ id: widget.id, kind, affected }, state.widgets),
    }
    interactionRef.current = next
    setInteraction(next)
  }

  function handleMultiResizeStart(event: ReactPointerEvent, handle: ResizeHandle) {
    if (!event.isPrimary || pinchRef.current) return
    if (event.button !== 0) return
    if (!selectionBounds) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)

    const topLevel = topLevelSelection(state.widgets, state.selectedIds).filter((w) => !w.locked)
    if (topLevel.length === 0) return

    const affectedIds = new Set(topLevel.map((item) => item.id))
    const elements = new Map<string, HTMLElement>()
    const selectionEl = canvasRef.current?.querySelector<HTMLElement>('[data-selection-bounds="true"]')
    if (selectionEl) elements.set('__selection__', selectionEl)
    canvasRef.current?.querySelectorAll<HTMLElement>(':scope > [data-widget-id]').forEach((element) => {
      const id = element.dataset.widgetId
      if (id && affectedIds.has(id)) elements.set(id, element)
    })
    const affected = topLevel.map((item) => ({
      id: item.id,
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
    }))
    const next: Interaction = {
      id: '__selection__',
      pointerId: event.pointerId,
      captureTarget: event.currentTarget,
      kind: 'resize',
      resizeHandle: handle,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: selectionBounds.x,
      startY: selectionBounds.y,
      startWidth: selectionBounds.width,
      startHeight: selectionBounds.height,
      x: selectionBounds.x,
      y: selectionBounds.y,
      width: selectionBounds.width,
      height: selectionBounds.height,
      affected,
      positions: Object.fromEntries(
        topLevel.map((item) => [item.id, { x: item.x, y: item.y, width: item.width, height: item.height }]),
      ),
      elements,
      started: false,
      collapseSelectionOnTap: false,
      prep: prepareGesture({ id: '__selection__', kind: 'resize', affected }, state.widgets),
    }
    interactionRef.current = next
    setInteraction(next)
  }

  const handActive = tool === 'hand' || spacePressed

  function marqueePoint(origin: Pick<MarqueeState, 'canvasLeft' | 'canvasTop'>, clientX: number, clientY: number) {
    return {
      x: Math.max(0, Math.min(screen?.width ?? 0, (clientX - origin.canvasLeft) / state.zoom)),
      y: Math.max(0, Math.min(screen?.height ?? 0, (clientY - origin.canvasTop) / state.zoom)),
    }
  }

  // Only widgets fully enclosed by the marquee are hit. A drag that starts inside a
  // background widget can never enclose it, so dragging across items placed on top of
  // another widget selects just those items, not the widget underneath.
  const computeHitIds = useCallback(
    (marquee: MarqueeState): string[] =>
      state.widgets
        .filter(
          (widget) =>
            widget.visible !== false &&
            !widget.locked &&
            widget.x >= marquee.x &&
            widget.y >= marquee.y &&
            widget.x + widget.width <= marquee.x + marquee.width &&
            widget.y + widget.height <= marquee.y + marquee.height,
        )
        .map((widget) => widget.id),
    [state.widgets],
  )

  function beginMarquee(event: ReactPointerEvent<HTMLElement>, targetWidgetId?: string | null) {
    if (!event.isPrimary || event.button !== 0 || !screen || pinchRef.current) return
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return
    const origin = { canvasLeft: rect.left, canvasTop: rect.top }
    const point = marqueePoint(origin, event.clientX, event.clientY)
    event.preventDefault()
    marqueeRef.current = {
      pointerId: event.pointerId,
      targetWidgetId: targetWidgetId ?? null,
      startX: point.x,
      startY: point.y,
      x: point.x,
      y: point.y,
      width: 0,
      height: 0,
      initialSelection: state.selectedIds,
      additive: event.shiftKey,
      ...origin,
    }
  }

  function moveMarquee(event: PointerEvent | ReactPointerEvent<HTMLElement>) {
    const current = marqueeRef.current
    if (!current || current.pointerId !== event.pointerId) return
    const point = marqueePoint(current, event.clientX, event.clientY)
    marqueeRef.current = {
      ...current,
      x: Math.min(current.startX, point.x),
      y: Math.min(current.startY, point.y),
      width: Math.abs(point.x - current.startX),
      height: Math.abs(point.y - current.startY),
    }
    // At most one render per frame, however often the pointer reports.
    if (marqueeFrameRef.current !== null) return
    marqueeFrameRef.current = window.requestAnimationFrame(() => {
      marqueeFrameRef.current = null
      const latest = marqueeRef.current
      if (!latest || (latest.width < MARQUEE_TAP_SIZE && latest.height < MARQUEE_TAP_SIZE)) return
      setMarquee(latest)
      const hitIds = computeHitIds(latest)
      if (latest.additive) {
        const next = new Set(latest.initialSelection)
        hitIds.forEach((id) => next.add(id))
        actions.select([...next])
      } else {
        actions.select(hitIds)
      }
    })
  }

  function endMarquee(event: PointerEvent | ReactPointerEvent<HTMLElement>) {
    const current = marqueeRef.current
    if (!current || current.pointerId !== event.pointerId) return
    if (marqueeFrameRef.current !== null) {
      window.cancelAnimationFrame(marqueeFrameRef.current)
      marqueeFrameRef.current = null
    }
    if (current.width < MARQUEE_TAP_SIZE && current.height < MARQUEE_TAP_SIZE) {
      if (current.targetWidgetId) {
        // A click (no drag) on a widget selects it; Shift+click toggles it in the selection.
        const targetId = current.targetWidgetId
        lastWidgetTapRef.current = { widgetId: targetId, time: Date.now() }
        actions.clearTableCell()
        if (current.additive) {
          const next = new Set(current.initialSelection)
          if (next.has(targetId)) next.delete(targetId)
          else next.add(targetId)
          actions.select([...next])
        } else {
          actions.select([targetId])
        }
        onWidgetSelect?.(targetId)
      } else if (!current.additive) {
        actions.clearSelection()
        actions.clearTableCell()
      }
    } else {
      lastWidgetTapRef.current = null
      const hitIds = computeHitIds(current)
      if (current.additive) {
        const next = new Set(current.initialSelection)
        hitIds.forEach((id) => next.add(id))
        actions.select([...next])
      } else {
        actions.select(hitIds)
      }
    }
    marqueeRef.current = null
    setMarquee(null)
  }

  const onMarqueeMove = useStableCallback(moveMarquee)
  const onMarqueeEnd = useStableCallback(endMarquee)
  useEffect(() => {
    const handleWindowPointerMove = (event: PointerEvent) => {
      if (marqueeRef.current) onMarqueeMove(event)
    }
    const handleWindowPointerUp = (event: PointerEvent) => {
      if (marqueeRef.current) onMarqueeEnd(event)
    }
    window.addEventListener('pointermove', handleWindowPointerMove)
    window.addEventListener('pointerup', handleWindowPointerUp)
    window.addEventListener('pointercancel', handleWindowPointerUp)
    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove)
      window.removeEventListener('pointerup', handleWindowPointerUp)
      window.removeEventListener('pointercancel', handleWindowPointerUp)
    }
  }, [onMarqueeMove, onMarqueeEnd])

  function handleViewportPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (editingWidgetId) {
      onInlineEditEnd()
    }
    if (focusedContainerId) {
      setFocusedContainerId(null)
    }
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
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

  function handleWidgetPointerDown(event: ReactPointerEvent<HTMLDivElement>, widget: (typeof state.widgets)[number]) {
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
    const isSelected = state.selectedIds.includes(widget.id)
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
    const isContainerWidget = isContainerType(widget.type) || state.widgets.some((w) => w.parentWidgetId === widget.id)
    if (isContainerWidget || widget.locked) {
      event.stopPropagation()
      beginMarquee(event, widget.id)
      return
    }

    // Any other widget: press selects it (Shift adds/removes), drag moves it at once.
    actions.clearTableCell()
    beginInteraction(event, widget, 'move')
  }

  /**
   * Drags the right edge of a table header: the column width follows the
   * pointer (previewed on the table's `<col>`), and one widget update is
   * committed on release.
   */
  function beginColumnResize(
    event: ReactPointerEvent<HTMLDivElement>,
    widget: (typeof state.widgets)[number],
    column: TableColumnRef,
  ) {
    if (!state.selectedIds.includes(widget.id) || state.selectedIds.length !== 1) {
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

  function beginPan(event: ReactPointerEvent<HTMLDivElement>, clearSelectionOnClick = true) {
    if (!event.isPrimary || pinchRef.current) return
    if (event.button !== 0) return
    const scrollport = scrollportRef.current
    if (!scrollport) return
    event.preventDefault()
    scrollport.setPointerCapture(event.pointerId)
    panRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      scrollLeft: scrollport.scrollLeft,
      scrollTop: scrollport.scrollTop,
      hasMoved: false,
      clearSelectionOnClick,
    }
  }

  function movePan(event: ReactPointerEvent<HTMLDivElement>) {
    if (pinchRef.current) return
    const pan = panRef.current
    const scrollport = scrollportRef.current
    if (!pan || !scrollport || pan.pointerId !== event.pointerId) return

    const dx = event.clientX - pan.startX
    const dy = event.clientY - pan.startY
    if (!pan.hasMoved && Math.hypot(dx, dy) < 4) return
    if (!pan.hasMoved) {
      pan.hasMoved = true
      setIsPanning(true)
    }
    scrollport.scrollLeft = pan.scrollLeft - dx
    scrollport.scrollTop = pan.scrollTop - dy
  }

  function endPan(event: ReactPointerEvent<HTMLDivElement>) {
    const pan = panRef.current
    if (!pan || pan.pointerId !== event.pointerId) {
      if (scrollportRef.current?.hasPointerCapture(event.pointerId)) {
        scrollportRef.current.releasePointerCapture(event.pointerId)
      }
      return
    }
    if (!pan.hasMoved && pan.clearSelectionOnClick) actions.clearSelection()
    panRef.current = null
    setIsPanning(false)
    if (scrollportRef.current?.hasPointerCapture(event.pointerId)) {
      scrollportRef.current.releasePointerCapture(event.pointerId)
    }
  }

  const handleViewportWheel = useCallback(
    (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      const canvas = canvasRef.current
      if (!canvas) return

      const canvasRect = canvas.getBoundingClientRect()
      zoomAnchorRef.current = {
        clientX: event.clientX,
        clientY: event.clientY,
        canvasX: (event.clientX - canvasRect.left) / state.zoom,
        canvasY: (event.clientY - canvasRect.top) / state.zoom,
      }

      const zoomFactor = Math.exp(-event.deltaY * 0.002)
      const nextZoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, state.zoom * zoomFactor))
      if (nextZoom === state.zoom) {
        zoomAnchorRef.current = null
        return
      }
      actions.setZoom(nextZoom)
    },
    [actions, state.zoom],
  )

  useEffect(() => {
    const scrollport = scrollportRef.current
    if (!scrollport) return

    scrollport.addEventListener('wheel', handleViewportWheel, { passive: false })
    return () => scrollport.removeEventListener('wheel', handleViewportWheel)
  }, [handleViewportWheel])

  // Two-finger pan and pinch-zoom for touch screens. While the fingers move, only
  // a CSS transform on the stage changes, which the compositor handles without a
  // React render, layout or repaint. Zoom and scroll are committed once, when a
  // finger lifts.
  useEffect(() => {
    const scrollport = scrollportRef.current
    if (!scrollport) return

    const touchesInside = (list: TouchList) =>
      Array.from(list).filter((touch) => touch.target instanceof Node && scrollport.contains(touch.target))

    const trackedPoints = (pinch: PinchState, list: TouchList) => {
      let first: Touch | undefined
      let second: Touch | undefined
      for (const touch of Array.from(list)) {
        if (touch.identifier === pinch.touchIds[0]) first = touch
        else if (touch.identifier === pinch.touchIds[1]) second = touch
      }
      return first && second ? { x1: first.clientX, y1: first.clientY, x2: second.clientX, y2: second.clientY } : null
    }

    // The first finger may already have started a pan, drag or marquee.
    const cancelSingleFingerGestures = () => {
      const pan = panRef.current
      if (pan) {
        if (scrollport.hasPointerCapture(pan.pointerId)) scrollport.releasePointerCapture(pan.pointerId)
        panRef.current = null
        setIsPanning(false)
      }
      const interaction = interactionRef.current
      if (interaction) {
        restoreInteractionStyles(interaction)
        if (interaction.captureTarget.hasPointerCapture(interaction.pointerId)) {
          interaction.captureTarget.releasePointerCapture(interaction.pointerId)
        }
        interactionRef.current = null
        setInteraction(null)
        setActiveAlignmentGuides(NO_ALIGNMENT_GUIDES)
        setActiveDistanceGuides(NO_DISTANCE_GUIDES)
      }
      const marquee = marqueeRef.current
      if (marquee) {
        if (marqueeFrameRef.current !== null) {
          window.cancelAnimationFrame(marqueeFrameRef.current)
          marqueeFrameRef.current = null
        }
        marqueeRef.current = null
        setMarquee(null)
        actions.select(marquee.initialSelection)
      }
    }

    const renderPinch = (pinch: PinchState) => {
      pinch.frame = null
      const points = pinch.latest
      const stage = stageRef.current
      if (!points || !stage) return
      const distance = Math.hypot(points.x2 - points.x1, points.y2 - points.y1)
      if (
        !pinch.zooming &&
        pinch.initialDistance > 0 &&
        Math.abs(distance / pinch.initialDistance - 1) >= PINCH_ZOOM_DEAD_ZONE
      ) {
        // A two-finger pan keeps its zoom until the fingers clearly spread or
        // pinch; zooming then starts from the current spread, without a jump.
        pinch.zooming = true
        pinch.initialDistance = distance
      }
      const zoom =
        pinch.zooming && pinch.initialDistance > 0
          ? Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, (pinch.initialZoom * distance) / pinch.initialDistance))
          : pinch.initialZoom
      const midX = (points.x1 + points.x2) / 2
      const midY = (points.y1 + points.y2) / 2
      // Keep the anchored canvas point under the fingers, but only as far as the
      // scroll range can place the canvas after the commit, so it cannot jump back.
      const left = Math.min(
        pinch.scrollportLeft + pinch.gutterX,
        Math.max(
          pinch.scrollportLeft + pinch.viewportWidth - pinch.gutterX - pinch.screenWidth * zoom,
          midX - pinch.anchorX * zoom,
        ),
      )
      const top = Math.min(
        pinch.scrollportTop + pinch.gutterY,
        Math.max(
          pinch.scrollportTop + pinch.viewportHeight - pinch.gutterY - pinch.screenHeight * zoom,
          midY - pinch.anchorY * zoom,
        ),
      )
      pinch.zoom = zoom
      pinch.left = left
      pinch.top = top
      stage.style.transformOrigin = '0 0'
      stage.style.willChange = 'transform'
      stage.style.transform = `translate3d(${left - pinch.startLeft}px, ${top - pinch.startTop}px, 0) scale(${zoom / pinch.initialZoom})`
    }

    const finishPinch = () => {
      const pinch = pinchRef.current
      if (!pinch) return
      pinchRef.current = null
      if (pinch.frame !== null) {
        window.cancelAnimationFrame(pinch.frame)
        renderPinch(pinch)
      }
      if (!pinch.latest) return
      const anchor: ZoomAnchor = { clientX: pinch.left, clientY: pinch.top, canvasX: 0, canvasY: 0 }
      if (pinch.zoom === zoomRef.current) {
        // Pan only: the layout did not change, so swap the transform for scrolling now.
        clearStageTransform(stageRef.current)
        const canvas = canvasRef.current
        if (canvas) scrollToAnchor(scrollport, canvas, anchor, pinch.zoom)
        return
      }
      // The zoom layout effect swaps the transform for the new layout and scroll position.
      zoomAnchorRef.current = anchor
      pinchCommitRef.current = true
      actions.setZoom(pinch.zoom)
    }

    const handleTouchStart = (event: TouchEvent) => {
      if (pinchRef.current) return
      const touches = touchesInside(event.touches)
      const canvas = canvasRef.current
      if (touches.length < 2 || !canvas || !stageRef.current) return
      cancelSingleFingerGestures()
      const [first, second] = touches
      const zoom = zoomRef.current
      const scrollportRect = scrollport.getBoundingClientRect()
      const canvasRect = canvas.getBoundingClientRect()
      const scrollportLeft = scrollportRect.left + scrollport.clientLeft
      const scrollportTop = scrollportRect.top + scrollport.clientTop
      const midX = (first.clientX + second.clientX) / 2
      const midY = (first.clientY + second.clientY) / 2
      pinchRef.current = {
        touchIds: [first.identifier, second.identifier],
        initialDistance: Math.hypot(second.clientX - first.clientX, second.clientY - first.clientY),
        initialZoom: zoom,
        zooming: false,
        anchorX: (midX - canvasRect.left) / zoom,
        anchorY: (midY - canvasRect.top) / zoom,
        startLeft: canvasRect.left,
        startTop: canvasRect.top,
        scrollportLeft,
        scrollportTop,
        viewportWidth: scrollport.clientWidth,
        viewportHeight: scrollport.clientHeight,
        // The canvas sits centered between equal gutters that do not depend on zoom.
        gutterX: canvasRect.left - scrollportLeft + scrollport.scrollLeft,
        gutterY: canvasRect.top - scrollportTop + scrollport.scrollTop,
        screenWidth: canvas.offsetWidth,
        screenHeight: canvas.offsetHeight,
        zoom,
        left: canvasRect.left,
        top: canvasRect.top,
        latest: null,
        frame: null,
      }
    }

    const handleTouchMove = (event: TouchEvent) => {
      const pinch = pinchRef.current
      if (!pinch) return
      event.preventDefault() // No page zoom or scroll while the canvas owns the gesture.
      const points = trackedPoints(pinch, event.touches)
      if (!points) return
      pinch.latest = points
      if (pinch.frame === null) pinch.frame = window.requestAnimationFrame(() => renderPinch(pinch))
    }

    const handleTouchEnd = (event: TouchEvent) => {
      const pinch = pinchRef.current
      if (pinch && !trackedPoints(pinch, event.touches)) finishPinch()
    }

    const handleGesture = (event: Event) => {
      event.preventDefault()
    }

    scrollport.addEventListener('touchstart', handleTouchStart, { passive: true })
    scrollport.addEventListener('touchmove', handleTouchMove, { passive: false })
    scrollport.addEventListener('touchend', handleTouchEnd, { passive: true })
    scrollport.addEventListener('touchcancel', handleTouchEnd, { passive: true })
    scrollport.addEventListener('gesturestart', handleGesture, { passive: false })
    scrollport.addEventListener('gesturechange', handleGesture, { passive: false })
    scrollport.addEventListener('gestureend', handleGesture, { passive: false })

    return () => {
      scrollport.removeEventListener('touchstart', handleTouchStart)
      scrollport.removeEventListener('touchmove', handleTouchMove)
      scrollport.removeEventListener('touchend', handleTouchEnd)
      scrollport.removeEventListener('touchcancel', handleTouchEnd)
      scrollport.removeEventListener('gesturestart', handleGesture)
      scrollport.removeEventListener('gesturechange', handleGesture)
      scrollport.removeEventListener('gestureend', handleGesture)
      const pinch = pinchRef.current
      if (pinch?.frame != null) window.cancelAnimationFrame(pinch.frame)
      pinchRef.current = null
    }
  }, [actions])

  function openContextMenu(event: ReactMouseEvent, widgetId: string) {
    event.preventDefault()
    event.stopPropagation()
    if (!commands) return
    // Right-clicking a table cell selects it and adds its row/column actions to the menu.
    const widget = runtime ? undefined : state.widgets.find((item) => item.id === widgetId)
    const cellKey = widget && !widget.locked ? tableCellKeyAt(event, widget) : undefined
    if (cellKey) {
      actions.selectTableCell(widgetId, cellKey)
      onWidgetSelect?.(widgetId)
      setContextMenu({ x: event.clientX, y: event.clientY, tableCell: { widgetId, key: cellKey } })
      return
    }
    // Right-clicking inside the selection keeps it, so the menu acts on all selected widgets.
    if (!state.selectedIds.includes(widgetId)) {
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

  function handleWidgetDoubleClick(event: ReactMouseEvent | ReactPointerEvent, widget: (typeof state.widgets)[number]) {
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
    const isTextOrButton = ['TEXT', 'BUTTON', 'PUSH_BUTTON', 'NAVIGATION_BUTTON', 'POPUP_BUTTON'].includes(type)
    const hasChildren = state.widgets.some((w) => w.parentWidgetId === widget.id)
    const isContainerWidget = isContainerType(type) || hasChildren

    // Container widget or widget with children: double click focuses into this container widget
    if (isContainerWidget) {
      setFocusedContainerId(widget.id)
      actions.select([widget.id])
      onWidgetSelect?.(widget.id)
      if ('pointerId' in event && event.pointerId !== undefined) {
        beginInteraction(event as ReactPointerEvent, widget, 'move')
      }
      return
    }

    // Inline-editable Text/Button widget
    if (isTextOrButton) {
      setFocusedContainerId(widget.id)
      actions.select([widget.id])
      onWidgetSelect?.(widget.id)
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
    setFocusedContainerId(widget.id)
    actions.select([widget.id])
    onWidgetSelect?.(widget.id)
    if ('pointerId' in event && event.pointerId !== undefined) {
      beginInteraction(event as ReactPointerEvent, widget, 'move')
    }
  }

  const insertPaletteWidget = useCallback(
    (payload: WidgetDropPayload, clientX: number, clientY: number) => {
      const canvas = canvasRef.current
      if (!payload.type || !screen || !canvas) return
      const rect = canvas.getBoundingClientRect()
      const clampedClientX = rect.width > 0 ? Math.max(rect.left, Math.min(rect.right, clientX)) : clientX
      const clampedClientY = rect.height > 0 ? Math.max(rect.top, Math.min(rect.bottom, clientY)) : clientY
      if (payload.symbolId) {
        onSymbolInsert?.(payload.symbolId, {
          x: Math.max(0, Math.min(screen.width, (clampedClientX - rect.left) / state.zoom)),
          y: Math.max(0, Math.min(screen.height, (clampedClientY - rect.top) / state.zoom)),
        })
        return
      }

      let width = payload.defaultSize?.width ?? 120
      let height = payload.defaultSize?.height ?? 80
      const rawX = Math.max(0, Math.min(screen.width - width, (clampedClientX - rect.left) / state.zoom - width / 2))
      const rawY = Math.max(0, Math.min(screen.height - height, (clampedClientY - rect.top) / state.zoom - height / 2))

      let x: number
      let y: number
      if (smartGuidesEnabled) {
        const snapResult = calculateSmartSnap({
          dragged: { x: rawX, y: rawY, width, height },
          targets: state.widgets.filter((widget) => widget.visible !== false),
          canvasWidth: screen.width,
          canvasHeight: screen.height,
          snapToGrid: state.snapToGrid,
          gridSize: state.gridSize,
        })
        x = snapResult.x
        y = snapResult.y
      } else {
        const snap = (value: number) => snapValue(value, state.snapToGrid, state.gridSize)
        x = snap(rawX)
        y = snap(rawY)
      }
      const cx = x + width / 2
      const cy = y + height / 2
      const parent = [...state.widgets]
        .reverse()
        .find(
          (widget) =>
            isContainerType(widget.type) &&
            ((x >= widget.x &&
              y >= widget.y &&
              x + width <= widget.x + widget.width &&
              y + height <= widget.y + widget.height) ||
              (cx >= widget.x && cx <= widget.x + widget.width && cy >= widget.y && cy <= widget.y + widget.height)),
        )
      if (payload.type.toUpperCase() === 'POPUP') {
        const owner = parent ?? { x: 0, y: 0, width: screen.width, height: screen.height }
        const clamped = clampToOwner({ x, y, width, height }, owner)
        x = clamped.x
        y = clamped.y
        width = clamped.width
        height = clamped.height
      }
      actions.addWidget({
        screenId: screen.id,
        type: payload.type === 'circle' ? 'ELLIPSE' : payload.type,
        name: payload.label || payload.name || payload.type,
        parentWidgetId: parent?.id ?? null,
        x,
        y,
        width,
        height,
        // Always on top, so a widget dropped into a container sits above its parent.
        zIndex: topZIndex(state.widgets),
        visible: payload.defaultVisible ?? true,
        rotation: 0,
        config: payload.defaultConfig ?? defaultConfig(payload.type),
      })
      rememberWidgetType(payload.type)
      onWidgetSelect?.('')
    },
    [
      actions,
      onSymbolInsert,
      onWidgetSelect,
      rememberWidgetType,
      screen,
      smartGuidesEnabled,
      state.gridSize,
      state.snapToGrid,
      state.widgets,
      state.zoom,
    ],
  )

  /**
   * Client point where a clicked palette item lands: the center of the single
   * selected container, else the center of the visible part of the screen.
   */
  const insertionPoint = useCallback(() => {
    const canvas = canvasRef.current
    const scrollport = scrollportRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const selected =
      state.selectedIds.length === 1 ? state.widgets.find((widget) => widget.id === state.selectedIds[0]) : undefined
    if (selected && isContainerType(selected.type)) {
      return {
        clientX: rect.left + (selected.x + selected.width / 2) * state.zoom,
        clientY: rect.top + (selected.y + selected.height / 2) * state.zoom,
      }
    }
    if (!scrollport) {
      return { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 }
    }
    const view = scrollport.getBoundingClientRect()
    const left = Math.max(rect.left, view.left)
    const right = Math.min(rect.right, view.right)
    const top = Math.max(rect.top, view.top)
    const bottom = Math.min(rect.bottom, view.bottom)
    if (right <= left || bottom <= top)
      return { clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 }
    return { clientX: (left + right) / 2, clientY: (top + bottom) / 2 }
  }, [state.selectedIds, state.widgets, state.zoom])

  useEffect(() => {
    if (!palettePointerDrop || processedPaletteDropRef.current === palettePointerDrop.id) return
    processedPaletteDropRef.current = palettePointerDrop.id
    const point =
      palettePointerDrop.clientX === undefined || palettePointerDrop.clientY === undefined
        ? insertionPoint()
        : { clientX: palettePointerDrop.clientX, clientY: palettePointerDrop.clientY }
    if (point) insertPaletteWidget(palettePointerDrop.item, point.clientX, point.clientY)
  }, [insertPaletteWidget, insertionPoint, palettePointerDrop])

  /**
   * A tag dropped on a widget is bound to it; dropped on empty canvas it
   * creates a value display bound to the tag. Several tags create a column.
   */
  function dropTags(tagIds: string[], clientX: number, clientY: number) {
    const canvas = canvasRef.current
    if (!canvas || !screen) return
    const rect = canvas.getBoundingClientRect()
    const x = (clientX - rect.left) / state.zoom
    const y = (clientY - rect.top) / state.zoom
    const target = [...state.widgets]
      .filter((widget) => widget.visible !== false && !isContainerType(widget.type))
      .sort((left, right) => right.zIndex - left.zIndex)
      .find((widget) => x >= widget.x && x <= widget.x + widget.width && y >= widget.y && y <= widget.y + widget.height)
    if (target && tagIds.length === 1) {
      actions.applyChanges({
        patches: [{ id: target.id, patch: { bindings: bindTag(target, tagIds[0]) } }],
        select: [target.id],
      })
      return
    }
    const byId = new Map((tags ?? []).map((tag) => [tag.id, tag]))
    const maxZ = Math.max(0, ...state.widgets.map((widget) => widget.zIndex))
    const created = tagIds.flatMap((tagId, index) => {
      const tag = byId.get(tagId)
      if (!tag) return []
      const widget = createWidgetFromTag(tag, screen.id, { x, y: y + index * 96 }, maxZ + index + 1)
      widget.x = Math.max(0, Math.min(screen.width - (widget.width ?? 0), widget.x ?? 0))
      widget.y = Math.max(0, Math.min(screen.height - (widget.height ?? 0), widget.y ?? 0))
      return [widget]
    })
    if (created.length) actions.applyChanges({ add: created })
  }

  const handleInsertImageFiles = useCallback(
    async (files: File[], clientPoint?: { clientX: number; clientY: number }) => {
      const screen = state.screen
      if (!screen || files.length === 0) return
      let dropPoint: { x: number; y: number } | undefined
      if (clientPoint && canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect()
        dropPoint = {
          x: (clientPoint.clientX - rect.left) / state.zoom,
          y: (clientPoint.clientY - rect.top) / state.zoom,
        }
      }
      await uploadAndCreateImageWidgets({
        files,
        dropPoint,
        screenId: screen.id,
        screenWidth: screen.width,
        screenHeight: screen.height,
        widgets: state.widgets,
        snapToGrid: state.snapToGrid,
        gridSize: state.gridSize,
        actions,
        t,
      })
    },
    [actions, state.gridSize, state.screen, state.snapToGrid, state.widgets, state.zoom, t],
  )

  // 3D files: dropped on a MODEL_3D widget they replace its model, elsewhere they create one.
  function handleDropModelFiles(files: File[], clientPoint: { clientX: number; clientY: number }) {
    const screen = state.screen
    if (!screen?.projectId || !canvasRef.current) return
    const rect = canvasRef.current.getBoundingClientRect()
    void placeModelFiles({
      files,
      dropPoint: {
        x: (clientPoint.clientX - rect.left) / state.zoom,
        y: (clientPoint.clientY - rect.top) / state.zoom,
      },
      projectId: screen.projectId,
      screenId: screen.id,
      screenWidth: screen.width,
      screenHeight: screen.height,
      widgets: state.widgets,
      actions,
      t,
    })
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    event.stopPropagation()
    const modelFiles = extractModelFiles(event.dataTransfer)
    if (modelFiles.length > 0) {
      handleDropModelFiles(modelFiles, { clientX: event.clientX, clientY: event.clientY })
      return
    }
    const imageFiles = extractImageFiles(event.dataTransfer)
    if (imageFiles.length > 0) {
      void handleInsertImageFiles(imageFiles, { clientX: event.clientX, clientY: event.clientY })
      return
    }
    const tagPayload = parseTagDragPayload(event.dataTransfer.getData(DESIGNER_TAG_MIME))
    if (tagPayload) {
      dropTags(tagPayload.tagIds, event.clientX, event.clientY)
      return
    }
    const raw = event.dataTransfer.getData(DESIGNER_WIDGET_MIME) || event.dataTransfer.getData('application/json')
    if (!raw) return
    try {
      insertPaletteWidget(JSON.parse(raw) as WidgetDropPayload, event.clientX, event.clientY)
    } catch {
      // Ignore unrelated drag payloads.
    }
  }

  // Stable handlers keep CanvasWidget's memo effective; they always run the latest closure.
  const onWidgetPointerDown = useStableCallback(handleWidgetPointerDown)
  const onResizeStart = useStableCallback((event: ReactPointerEvent, widget: DesignerWidget, handle: ResizeHandle) =>
    beginInteraction(event, widget, 'resize', handle),
  )
  const onMultiResizeStart = useStableCallback((event: ReactPointerEvent, handle: ResizeHandle) =>
    handleMultiResizeStart(event, handle),
  )
  const onWidgetContextMenu = useStableCallback(openContextMenu)
  const onWidgetDoubleClick = useStableCallback(handleWidgetDoubleClick)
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

  const cull = state.widgets.length > CULL_WIDGET_THRESHOLD
  const projectId = state.screen?.projectId
  // Built only when something the widgets show changes, not for guide, hover or marquee updates.
  const widgetElements = useMemo(
    () =>
      state.widgets.map((widget) => {
        const popupOwnerId = popupOwnerIds.get(widget.id) ?? null
        if (popupOwnerId && popupOwnerId !== focusedPopupId) return null
        const popupWidget = widget.type.toUpperCase() === 'POPUP'
        const focusedPopupLayer = popupOwnerId === focusedPopupId
        return (
          <CanvasWidget
            key={widget.id}
            widget={widget}
            zoom={state.zoom}
            renderedWidget={shownPopups.get(widget.id) ?? displayWidgetsById.get(widget.id) ?? widget}
            zIndex={focusedPopupLayer ? 10001 + (popupWidget ? 0 : widget.zIndex + 1) : widget.zIndex}
            selected={selectedIdSet.has(widget.id)}
            selectedCellKey={selectedCell?.widgetId === widget.id ? selectedCell.key : undefined}
            editing={editingWidgetId === widget.id}
            focused={focusedContainerId === widget.id}
            focusedContainer={focusedContainerId === widget.id}
            handActive={handActive}
            showResizeHandles={
              focusedContainerId === widget.id || (selectedIdSet.has(widget.id) && state.selectedIds.length === 1)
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
      state.zoom,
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
      state.selectedIds,
      state.widgets,
      tagValues,
    ],
  )

  return (
    <section className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-muted">
      <div
        className="absolute bottom-19 left-1/2 z-40 flex h-14 -translate-x-1/2 items-center gap-1.5 rounded-xl border border-border bg-card px-2 shadow-md"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <Button
          type="button"
          size="icon-lg"
          variant={tool === 'pointer' ? 'default' : 'ghost'}

          aria-label={t('designer.canvas.pointerTool')}
          title={t('designer.canvas.pointerToolTitle')}
          onClick={() => setTool('pointer')}
        >
          <MousePointer2 size={18} />
        </Button>
        <Button
          type="button"
          size="icon-lg"
          variant={tool === 'hand' ? 'default' : 'ghost'}

          aria-label={t('designer.canvas.handTool')}
          title={t('designer.canvas.handToolTitle')}
          onClick={() => setTool('hand')}
        >
          <Hand size={18} />
        </Button>
        <Button
          type="button"
          size="icon-lg"
          variant="ghost"
          onClick={handleFitToWindow}
          disabled={!screen}
          aria-label={t('designer.canvas.fitToWindow')}
          title={`${t('designer.canvas.fitToWindow')} (${formatShortcut(['shift', '1'])})`}
        >
          <Scan size={18} />
        </Button>
        <div className="mx-1 h-6 w-px bg-border" aria-hidden="true" />
        <Button
          type="button"
          size="icon-lg"
          variant="ghost"

          onClick={actions.undo}
          disabled={!state.canUndo}
          aria-label={t('designerHeader.undo')}
          title={`${t('designerHeader.undo')} (${formatShortcut(['mod', 'Z'])})`}
        >
          <Undo2 size={18} />
        </Button>
        <Button
          type="button"
          size="icon-lg"
          variant="ghost"

          onClick={actions.redo}
          disabled={!state.canRedo}
          aria-label={t('designerHeader.redo')}
          title={`${t('designerHeader.redo')} (${formatShortcut(['mod', 'shift', 'Z'])})`}
        >
          <Redo2 size={18} />
        </Button>
        {commands && (
          <>
            <div className="mx-1 h-6 w-px bg-border" aria-hidden="true" />
            <Button
              type="button"
              size="icon-lg"
              variant="ghost"
              onClick={commands.duplicate}
              disabled={state.selectedIds.length === 0}
              aria-label={t('designer.canvas.duplicate')}
              title={`${t('designer.canvas.duplicate')} (${formatShortcut(['mod', 'D'])})`}
            >
              <CopyPlus size={18} />
            </Button>
            <Button
              type="button"
              size="icon-lg"
              variant="ghost"
              onClick={commands.deleteSelection}
              disabled={state.selectedIds.length === 0}
              aria-label={t('designer.canvas.delete')}
              title={`${t('designer.canvas.delete')} (⌫)`}
            >
              <Trash2 size={18} />
            </Button>
          </>
        )}
        {onShowShortcuts && (
          <Button
            type="button"
            size="icon-lg"
            variant="ghost"

            onClick={onShowShortcuts}
            aria-label={t('designer.shortcuts.title')}
            title={`${t('designer.shortcuts.title')} (?)`}
          >
            <Keyboard size={18} />
          </Button>
        )}

        {locale && projectLanguages && projectLanguages.length > 0 && (
          <>
            <div className="mx-1 h-6 w-px bg-border" aria-hidden="true" />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon-lg"
                  variant="ghost"

                  disabled={localeSwitchPending}
                  title={t('designer.canvas.designLanguageTitle', {
                    language: projectLanguages.find((l) => l.locale === locale)?.displayName ?? locale,
                  })}
                  aria-label={t('designer.canvas.changeDesignLanguage')}
                >
                  <Languages size={18} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="center" side="top" className="min-w-[170px] p-1 shadow-lg">
                <DropdownMenuLabel className="px-2 py-1 text-3xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {t('designer.canvas.designLanguage')}
                </DropdownMenuLabel>
                {projectLanguages.map((language) => {
                  const isSelected = language.locale === locale
                  return (
                    <DropdownMenuItem
                      key={language.locale}
                      onClick={() => onLocaleChange?.(language.locale)}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs',
                        isSelected && 'bg-primary/10 font-medium text-primary',
                      )}
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="truncate">{language.displayName}</span>
                        {language.isDefault && (
                          <span className="text-3xs text-muted-foreground">
                            ({t('designer.properties.defaultLanguage')})
                          </span>
                        )}
                      </div>
                      {isSelected && <Check size={13} className="shrink-0 text-primary" />}
                    </DropdownMenuItem>
                  )
                })}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {showRulers && screen && (
          <CanvasRulers
            scrollportRef={scrollportRef}
            canvasRef={canvasRef}
            zoom={state.zoom}
            selection={selectionBounds}
          />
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
          onContextMenu={openCanvasContextMenu}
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
                    width: `calc(${screen.width * state.zoom}px + max(${CANVAS_HORIZONTAL_GUTTER}px, 100%))`,
                    height: `calc(${screen.height * state.zoom}px + max(${CANVAS_VERTICAL_GUTTER}px, 100%))`,
                  }
                : undefined
            }
            className="flex min-h-full min-w-full items-center justify-center"
          >
            {screen ? (
              <div
                ref={stageRef}
                style={{ width: screen.width * state.zoom, height: screen.height * state.zoom }}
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
                    transform: `scale(${state.zoom})`,
                    transformOrigin: 'top left',
                    backgroundColor: screen.background || '#ffffff',
                    // A fine grid (e.g. 0.5 px) still snaps but is not drawn: its lines would fill the screen.
                    backgroundImage:
                      showGrid && state.gridSize * state.zoom >= 4
                        ? `linear-gradient(to right, ${effectiveGridColor} 1px, transparent 1px), linear-gradient(to bottom, ${effectiveGridColor} 1px, transparent 1px)`
                        : 'none',
                    backgroundSize: `${state.gridSize}px ${state.gridSize}px`,
                  }}
                  className="absolute left-0 top-0 overflow-hidden border border-border shadow-md"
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
                  {selectionBounds && state.selectedIds.length > 1 && !handActive && (
                    <div
                      data-selection-bounds="true"
                      className="pointer-events-none absolute z-30 border border-primary outline outline-1 outline-primary/50"
                      style={{
                        left: selectionBounds.x,
                        top: selectionBounds.y,
                        width: selectionBounds.width,
                        height: selectionBounds.height,
                      }}
                    >
                      {RESIZE_HANDLES.map((handle) => (
                        <Button
                          variant="ghost"
                          key={handle.direction}
                          type="button"
                          aria-label={t(handle.labelKey)}
                          onPointerDown={(event) => onMultiResizeStart(event, handle.direction)}
                          className={`pointer-events-auto absolute z-10 min-h-0 touch-none rounded-sm border border-background bg-primary p-0 hover:bg-primary ${handle.className}`}
                          style={{
                            cursor: handle.cursor,
                            width: 8 / state.zoom,
                            height: 8 / state.zoom,
                            borderWidth: 1 / state.zoom,
                            borderRadius: 1 / state.zoom,
                          }}
                        />
                      ))}
                    </div>
                  )}
                  {screen && smartGuidesEnabled && (
                    <SmartGuidesOverlay
                      canvasWidth={screen.width}
                      canvasHeight={screen.height}
                      alignmentGuides={activeAlignmentGuides}
                      distanceGuides={activeDistanceGuides.length > 0 ? activeDistanceGuides : altDistanceGuides}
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
                <CollaboratorsOverlay canvasRef={canvasRef} scrollportRef={scrollportRef} zoom={state.zoom} />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t('designer.canvas.loadingScreen')}</p>
            )}
          </div>
        </div>
      </div>

      {/* Phones: the tab bar under the canvas pads the bottom safe area instead. */}
      <footer className="flex h-[calc(3.5rem+env(safe-area-inset-bottom,0px))] shrink-0 items-center justify-between gap-3 border-t border-border bg-field-hover px-5 pb-[env(safe-area-inset-bottom,0px)] text-xs text-muted-foreground max-md:h-9 max-md:px-2 max-md:pb-0 max-md:text-2xs">
        <div className="flex min-w-0 items-center gap-5">
          <span className="flex min-w-0 items-center gap-3 truncate">
            <span>{screen ? `${screen.width} × ${screen.height}` : '—'}</span>
            <span className="h-4 w-px bg-border" aria-hidden="true" />
            <span>{t('designer.canvas.gridSize', { size: state.gridSize })}</span>
            {state.widgets.length > 0 && (
              <>
                <span className="h-4 w-px bg-border" aria-hidden="true" />
                <span>{t('designer.tools.widgetCount', { count: state.widgets.length })}</span>
              </>
            )}
          </span>
          <label
            className="flex shrink-0 items-center gap-2 text-foreground/80 max-md:hidden"
            title={t('designer.canvas.smartGuidesToggle')}
          >
            <Magnet size={15} className="text-muted-foreground" aria-hidden="true" />
            {t('designer.canvas.smartGuides')}
            <Switch
              size="sm"
              checked={smartGuidesEnabled}
              onCheckedChange={(checked) => setPreference('smartGuides', checked)}
            />
          </label>
          <label
            className="flex shrink-0 items-center gap-2 text-foreground/80 max-md:hidden"
            title={t('designer.tools.rulersToggle')}
          >
            <Ruler size={15} className="text-muted-foreground" aria-hidden="true" />
            {t('designer.tools.rulers')}
            <Switch
              size="sm"
              checked={showRulers}
              onCheckedChange={(checked) => setPreference('showRulers', checked)}
            />
          </label>
          {runtime && forcedCount > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="xs"
              onClick={simulatorOverrides.clear}
              className="text-2xs text-warning"
              title={t('designer.binding.releaseAllForced')}
            >
              {t('designer.binding.forcedCount', { count: forcedCount })}
            </Button>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="flex h-9 items-center rounded-lg border border-border bg-card max-md:h-7">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="rounded-r-none max-md:size-7"
              aria-label={t('designer.zoomOut')}
              title={`${t('designer.zoomOut')} (${formatShortcut(['mod', '−'])})`}
              disabled={state.zoom <= MIN_ZOOM}
              onClick={() => (commands ? commands.zoomOut() : actions.setZoom(state.zoom - 0.25))}
            >
              <Minus size={16} />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-full w-16 rounded-none px-1 text-sm font-semibold tabular-nums text-foreground"
              aria-label={t('designer.shortcuts.zoomReset')}
              title={`${t('designer.shortcuts.zoomReset')} (${formatShortcut(['mod', '0'])})`}
              onClick={() => actions.setZoom(1)}
            >
              {Math.round(state.zoom * 100)}%
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="rounded-l-none max-md:size-7"
              aria-label={t('designer.zoomIn')}
              title={`${t('designer.zoomIn')} (${formatShortcut(['mod', '+'])})`}
              disabled={state.zoom >= MAX_ZOOM}
              onClick={() => (commands ? commands.zoomIn() : actions.setZoom(state.zoom + 0.25))}
            >
              <Plus size={16} />
            </Button>
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="max-md:size-7"
            onClick={handleFitToWindow}
            disabled={!screen}
            aria-label={t('designer.canvas.fitToWindow')}
            title={`${t('designer.canvas.fitToWindow')} (${formatShortcut(['shift', '1'])})`}
          >
            <Maximize2 size={16} />
          </Button>
        </div>
      </footer>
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
          zoom={state.zoom}
          onCommit={(series) => actions.updateWidgetConfig(editingLegendWidget.id, { series })}
          onMove={(seriesId) => setEditingLegend({ widgetId: editingLegendWidget.id, seriesId })}
          onClose={() => setEditingLegend(null)}
        />
      )}
      {activeEditingCell && editingTable && (
        <TableCellInlineEditor
          key={`${activeEditingCell.widgetId}:${activeEditingCell.key}`}
          widget={editingTable}
          cellKey={activeEditingCell.key}
          zoom={state.zoom}
          onCommit={(config) => actions.updateWidget(editingTable.id, { config })}
          onMove={(key) => {
            if (!key) {
              setEditingCell(null)
              return
            }
            actions.selectTableCell(editingTable.id, key)
            // Cells showing a tag are only selected: their value comes from the tag.
            // (Typing only changes text, so the bindings of `editingTable` are current.)
            setEditingCell(
              isTableCellTextEditable(editingTable.config, editingTable.bindings, key, t)
                ? { widgetId: editingTable.id, key }
                : null,
            )
          }}
          onClose={() => setEditingCell(null)}
        />
      )}
    </section>
  )
}

/** The parts of the resize rules a gesture carries (the handles are filtered by CanvasWidget). */
function resizeRulesOf(widget: DesignerWidget): Pick<Interaction, 'aspectRatio'> {
  return { aspectRatio: widgetResizeRules(widget).aspectRatio }
}

/** Corner drag that keeps the width / height ratio of the start; the larger pointer change leads. */
function resizeKeepingRatio(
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

function resizeFromHandle(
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

function defaultConfig(type: string): Record<string, unknown> {
  switch (type.toUpperCase()) {
    case 'TEXT':
      return { text: i18n.t('widgets.defaults.TEXT.text'), fontSize: 16, color: '#f8fafc', align: 'center' }
    case 'BUTTON':
      return { text: i18n.t('widgets.defaults.BUTTON.text'), variant: 'primary' }
    case 'RECTANGLE':
    case 'ELLIPSE':
    case 'CIRCLE':
      return { fill: '#1e293b', stroke: '#64748b' }
    case 'ICON': {
      const theme = useThemeStore.getState().theme
      const isDark =
        theme === 'dark' ||
        (theme === 'system' &&
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches)
      return { icon: 'activity', color: isDark ? '#f8fafc' : '#0f172a', background: 'transparent' }
    }
    default:
      return {}
  }
}
