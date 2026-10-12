import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import {
  Activity,
  ChartSpline,
  ChevronDown,
  ChevronRight,
  Clock3,
  Cog,
  Fan,
  Flame,
  Image as ImageIcon,
  LayoutGrid,
  PanelLeftClose,
  RadioTower,
  RotateCw,
  Search,
  Trash2,
  Wind,
  X,
  Zap,
} from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { cn } from '@/utils/cn'
import { JsonEditorPanel, type JsonEditorPanelProps } from './JsonEditorPanel'
import { Blocks, DEFAULT_PALETTE, DESIGNER_WIDGET_MIME } from '../constants/palette.constants'
import type { DesignerPaletteItem } from '../constants/palette.constants'
import { localizeWidgetDefaults } from '../utils/palette.utils'
export type { DesignerPaletteItem } from '../constants/palette.constants'

export type DesignerSidebarMode = 'widgets' | 'components' | 'json'

export interface PalettePointerDrop {
  id: number
  item: DesignerPaletteItem
  /** Drop point; omitted for a click, which inserts at the center of the view. */
  clientX?: number
  clientY?: number
}

interface PalettePointerInteraction {
  pointerId: number
  item: DesignerPaletteItem
  startClientX: number
  startClientY: number
  dragging: boolean
}

export interface DesignerSidebarProps {
  /** The last successfully persisted JSON document. */
  jsonValue?: string
  /** Called by the JSON panel only after explicit Save & apply. */
  onJsonSave?: JsonEditorPanelProps['onSave']
  /** Override the built-in palette while keeping the same drag payload contract. */
  paletteItems?: readonly DesignerPaletteItem[]
  /** Called after the standard drag payload has been written to dataTransfer. */
  onWidgetDragStart?: (event: DragEvent<HTMLButtonElement>, item: DesignerPaletteItem) => void
  /** Optional shortcut for inserting a component without dragging. */
  onWidgetClick?: (item: DesignerPaletteItem) => void
  /** Saved project components, shown as "Components" above the categories. */
  symbolItems?: readonly DesignerPaletteItem[]
  /** Repeat-for-tags or delete of a saved component. */
  onSymbolAction?: (symbolId: string, action: 'repeat' | 'delete') => void
  /** Receives a completed touch or pen drag so the canvas can insert the widget. */
  onWidgetPointerDrop?: (item: DesignerPaletteItem, point: { clientX: number; clientY: number }) => void
  validateJson?: JsonEditorPanelProps['validate']
  activeMode?: DesignerSidebarMode
  defaultMode?: DesignerSidebarMode
  onModeChange?: (mode: DesignerSidebarMode) => void
  disabled?: boolean
  savingJson?: boolean
  selectedWidgetId?: string | null
  documentDirty?: boolean
  className?: string
  onClose?: () => void
  hideModeTabs?: boolean
}

function getDragPayload(item: DesignerPaletteItem) {
  return JSON.stringify({
    type: item.type,
    label: item.label,
    defaultSize: item.defaultSize,
    defaultConfig: item.defaultConfig,
    defaultVisible: item.defaultVisible,
    symbolId: item.symbolId,
  })
}

function WidgetVisualPreview({ item }: { item: DesignerPaletteItem }) {
  const { t } = useTranslation()
  const type = item.type.toUpperCase()
  const Icon = item.icon ?? Blocks

  if (item.icon) {
    return <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
  }

  switch (type) {
    case 'BUTTON':
      return (
        <div className="flex h-5 w-14 items-center justify-center rounded bg-blue-600 px-1 text-[9px] font-semibold text-white shadow-xs">
          {t('designer.palette.preview.button')}
        </div>
      )
    case 'PUSH_BUTTON':
      return (
        <div className="flex h-5 w-14 items-center justify-center rounded bg-blue-700 px-1 text-[9px] font-bold text-white shadow-xs">
          {t('widgets.defaults.PUSH_BUTTON.text')}
        </div>
      )
    case 'TOGGLE_BUTTON':
      return (
        <div className="flex h-5 w-14 items-center justify-center rounded bg-emerald-600 px-1 text-[8px] font-semibold text-white shadow-xs">
          {t('widgets.states.running')}
        </div>
      )
    case 'SWITCH':
      return (
        <div className="flex items-center gap-1">
          <div className="relative h-3.5 w-6 rounded-full bg-emerald-500 p-0.5 shadow-2xs">
            <div className="ml-auto h-2.5 w-2.5 rounded-full bg-white shadow-xs" />
          </div>
        </div>
      )
    case 'NUMERIC_INPUT':
      return (
        <div className="flex h-5 w-14 items-center justify-between rounded border border-slate-300 bg-white px-1 font-mono text-[8.5px] text-slate-800 shadow-2xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
          <span>50%</span>
          <div className="flex flex-col text-[5px] leading-none text-slate-400">
            <span>▲</span>
            <span>▼</span>
          </div>
        </div>
      )
    case 'NAVIGATION_BUTTON':
      return (
        <div className="flex h-5 w-14 items-center justify-between rounded border border-slate-200 bg-white px-1.5 text-[8px] font-medium text-slate-800 shadow-2xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <span>{t('designer.palette.preview.navigation')}</span>
          <span className="text-[9px] text-blue-500">›</span>
        </div>
      )
    case 'PROGRESS_BAR':
      return (
        <div className="flex h-5 w-14 flex-col justify-center gap-0.5">
          <div className="flex justify-between text-[6.5px] font-mono leading-none text-slate-500 dark:text-slate-400">
            <span>87%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
            <div className="h-full w-[87%] rounded-full bg-blue-600" />
          </div>
        </div>
      )
    case 'TANK':
      return (
        <div className="relative h-6 w-5 overflow-hidden rounded-b-md border border-slate-400 bg-slate-100 shadow-2xs dark:border-slate-600 dark:bg-slate-800">
          <div className="absolute bottom-0 h-3/5 w-full bg-sky-400" />
          <span className="absolute inset-0 flex items-center justify-center font-mono text-[6px] font-bold text-slate-900 dark:text-white">
            65%
          </span>
        </div>
      )
    case 'PIPE':
      return (
        <div className="flex h-5 w-14 items-center justify-center">
          <div className="h-2 w-full rounded-full border border-slate-400 bg-gradient-to-r from-sky-400 via-sky-200 to-sky-400 shadow-2xs dark:border-slate-600" />
        </div>
      )
    case 'LED':
      return (
        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 shadow-xs shadow-emerald-500 ring-2 ring-emerald-300 dark:ring-emerald-800">
          <div className="h-1.5 w-1.5 rounded-full bg-white opacity-80" />
        </div>
      )
    case 'DATETIME':
      return (
        <div className="flex items-center gap-1 rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-[7.5px] font-bold text-slate-800 shadow-2xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <Clock3 size={9} className="text-blue-500" />
          <span>12:45</span>
        </div>
      )
    case 'CHART':
      return (
        <div className="flex h-5 w-11 items-end justify-center gap-1 border-b border-slate-300 pb-0.5 dark:border-slate-600">
          <div className="h-2 w-1.5 rounded-t-xs bg-blue-400" />
          <div className="h-4 w-1.5 rounded-t-xs bg-blue-600" />
          <div className="h-2.5 w-1.5 rounded-t-xs bg-blue-500" />
        </div>
      )
    case 'REALTIME_TREND':
      return (
        <div className="flex h-5 w-11 items-center justify-center text-blue-600 dark:text-blue-400">
          <ChartSpline size={18} />
        </div>
      )
    case 'TAG_TABLE':
    case 'DATA_TABLE':
      return (
        <div className="flex h-5 w-11 flex-col justify-center gap-0.5 rounded border border-slate-200 bg-white p-0.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
          <div className="h-1 w-full rounded-2xs bg-blue-500/40" />
          <div className="h-0.5 w-full rounded-2xs bg-slate-200 dark:bg-slate-700" />
          <div className="h-0.5 w-full rounded-2xs bg-slate-200 dark:bg-slate-700" />
        </div>
      )
    case 'MOTOR':
      return (
        <div className="relative flex h-6 w-6 items-center justify-center text-slate-700 dark:text-slate-200">
          <Cog size={19} className="text-slate-700 dark:text-slate-200" />
          <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full border border-white bg-emerald-500 dark:border-slate-900" />
        </div>
      )
    case 'PUMP':
      return (
        <div className="relative flex h-6 w-6 items-center justify-center text-slate-700 dark:text-slate-200">
          <RotateCw size={17} className="text-slate-700 dark:text-slate-200" />
          <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full border border-white bg-emerald-500 dark:border-slate-900" />
        </div>
      )
    case 'VALVE':
      return (
        <div className="relative flex h-6 w-6 items-center justify-center text-slate-700 dark:text-slate-200">
          <Wind size={18} className="text-slate-700 dark:text-slate-200" />
          <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full border border-white bg-emerald-500 dark:border-slate-900" />
        </div>
      )
    case 'CONVEYOR':
      return (
        <div className="relative flex h-4.5 w-12 items-center justify-between rounded border border-slate-400 bg-slate-100 px-1 dark:border-slate-600 dark:bg-slate-800">
          <div className="h-2.5 w-2.5 rounded-full border border-slate-500 flex items-center justify-center">
            <div className="h-1 w-1 rounded-full bg-emerald-500" />
          </div>
          <div className="h-2.5 w-2.5 rounded-full border border-slate-500 flex items-center justify-center">
            <div className="h-1 w-1 rounded-full bg-emerald-500" />
          </div>
        </div>
      )
    case 'FAN':
      return (
        <div className="relative flex h-6 w-6 items-center justify-center text-slate-700 dark:text-slate-200">
          <Fan size={19} className="text-slate-700 dark:text-slate-200" />
          <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full border border-white bg-emerald-500 dark:border-slate-900" />
        </div>
      )
    case 'SENSOR':
      return (
        <div className="relative flex h-6 w-6 items-center justify-center text-blue-600 dark:text-blue-400">
          <RadioTower size={18} />
          <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full border border-white bg-emerald-500 dark:border-slate-900" />
        </div>
      )
    case 'HEATER':
      return (
        <div className="relative flex h-6 w-6 items-center justify-center text-amber-500">
          <Flame size={18} />
          <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full border border-white bg-amber-500 dark:border-slate-900" />
        </div>
      )
    case 'CIRCUIT_BREAKER':
      return (
        <div className="relative flex h-6 w-6 items-center justify-center text-amber-400">
          <Zap size={18} />
          <span className="absolute -top-0.5 -right-0.5 h-1.5 w-1.5 rounded-full border border-white bg-emerald-500 dark:border-slate-900" />
        </div>
      )
    case 'TEXT':
      return (
        <div className="flex h-5 items-center justify-center font-serif text-xs font-bold text-slate-800 dark:text-slate-100">
          Aa {t('widgets.defaults.TEXT.text')}
        </div>
      )
    case 'IMAGE':
      return (
        <div className="flex h-5 w-10 items-center justify-center rounded border border-dashed border-slate-300 bg-slate-100/80 text-slate-400 dark:border-slate-600 dark:bg-slate-800">
          <ImageIcon size={13} />
        </div>
      )
    case 'ICON':
      return (
        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400">
          <Activity size={13} />
        </div>
      )
    case 'RECTANGLE':
      return (
        <div className="h-4.5 w-10 rounded border border-slate-400 bg-slate-100 shadow-2xs dark:border-slate-500 dark:bg-slate-800/80" />
      )
    case 'ELLIPSE':
    case 'CIRCLE':
      return (
        <div className="h-5 w-5 rounded-full border border-slate-400 bg-slate-100 shadow-2xs dark:border-slate-500 dark:bg-slate-800/80" />
      )
    case 'LINE':
      return (
        <div className="flex h-5 w-10 items-center justify-center">
          <div className="h-0.5 w-full rounded-full bg-slate-400 dark:bg-slate-500" />
        </div>
      )
    case 'PANEL':
      return (
        <div className="flex h-5 w-11 flex-col rounded border border-slate-300 bg-white p-0.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800">
          <div className="h-1 w-2/3 rounded-xs bg-slate-200 dark:bg-slate-700" />
        </div>
      )
    case 'GROUP':
      return (
        <div className="flex h-5 w-11 items-center justify-center rounded border border-dashed border-slate-400 text-[7px] font-mono text-slate-400 dark:border-slate-600">
          {t('designer.palette.preview.group')}
        </div>
      )
    default:
      return (
        <div className="flex h-5 w-5 items-center justify-center rounded bg-blue-500/10 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400">
          <Icon size={14} />
        </div>
      )
  }
}

export function DesignerSidebar({
  jsonValue,
  onJsonSave,
  paletteItems = DEFAULT_PALETTE,
  onWidgetDragStart,
  onWidgetClick,
  onWidgetPointerDrop,
  symbolItems,
  onSymbolAction,
  validateJson,
  activeMode,
  defaultMode = 'widgets',
  onModeChange,
  disabled = false,
  savingJson = false,
  selectedWidgetId,
  documentDirty = false,
  className,
  onClose,
  hideModeTabs = false,
}: DesignerSidebarProps) {
  const { t } = useTranslation()
  const [internalMode, setInternalMode] = useState<DesignerSidebarMode>(defaultMode)
  const [search, setSearch] = useState('')
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set())
  const pointerInteractionRef = useRef<PalettePointerInteraction | null>(null)
  const suppressNextClickRef = useRef(false)
  const dragSessionRef = useRef<{
    item: DesignerPaletteItem
    startX: number
    startY: number
    startTime: number
    movedFar: boolean
  } | null>(null)
  const lastClickTimestampRef = useRef(0)
  // Touch drags have no native drag image; this ghost follows the finger. It is
  // moved with a transform from a frame callback, so dragging costs no renders.
  const [dragGhostItem, setDragGhostItem] = useState<DesignerPaletteItem | null>(null)
  const dragGhostRef = useRef<HTMLDivElement>(null)
  const dragGhostPointRef = useRef({ x: 0, y: 0 })
  const dragGhostFrameRef = useRef<number | null>(null)
  const mode = activeMode ?? internalMode

  const placeDragGhost = useCallback(() => {
    dragGhostFrameRef.current = null
    const ghost = dragGhostRef.current
    if (!ghost) return
    const { x, y } = dragGhostPointRef.current
    // Centered above the touch point, so the finger does not hide it.
    ghost.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, calc(-100% - 12px))`
  }, [])

  useLayoutEffect(() => {
    if (dragGhostItem) placeDragGhost()
  }, [dragGhostItem, placeDragGhost])

  const getCategoryLabel = useCallback(
    (category: string) => {
      const catKey = category.toLowerCase()
      switch (catKey) {
        case 'basic':
          return t('designer.palette.categoryBasic')
        case 'shapes':
          return t('designer.palette.categoryShapes')
        case 'layout':
          return t('designer.palette.categoryLayout')
        case 'controls':
          return t('designer.palette.categoryControls')
        case 'display':
          return t('designer.palette.categoryDisplay')
        case 'data':
          return t('designer.palette.categoryData')
        case 'industrial':
          return t('designer.palette.categoryIndustrial')
        case 'symbol':
          return t('designer.palette.categorySymbol')
        case 'components':
          return t('designer.palette.categoryComponents')
        case 'widgets':
          // Fallback group for palette items without a category.
          return t('designer.sidebar.widgets')
        default:
          return category
      }
    },
    [t],
  )

  const getWidgetLabel = (item: DesignerPaletteItem) => {
    if (item.symbolId) return item.label
    if (item.labelKey) return t(item.labelKey)
    return t(`designer.palette.items.${item.type}`, item.label)
  }

  const getWidgetDescription = useCallback(
    (item: DesignerPaletteItem) => (item.descriptionKey ? t(item.descriptionKey) : item.description),
    [t],
  )

  const groupedItems = useMemo(() => {
    const query = search.trim().toLowerCase()
    const filtered = paletteItems.filter((item) => {
      if (!query) return true
      const translatedLabel = item.labelKey ? t(item.labelKey) : t(`designer.palette.items.${item.type}`, item.label)
      const translatedCat = getCategoryLabel(item.category || '')
      return `${item.label} ${translatedLabel} ${item.type} ${item.category ?? ''} ${translatedCat} ${getWidgetDescription(item) ?? ''}`
        .toLowerCase()
        .includes(query)
    })

    const groups: Record<string, DesignerPaletteItem[]> = {}
    const components = (symbolItems ?? []).filter(
      (item) =>
        !query || `${item.label} ${item.category ?? ''} ${item.description ?? ''}`.toLowerCase().includes(query),
    )
    if (components.length) groups.components = components
    return filtered.reduce<Record<string, DesignerPaletteItem[]>>((result, item) => {
      const category = item.category || 'Widgets'
      ;(result[category] ||= []).push(item)
      return result
    }, groups)
  }, [getCategoryLabel, getWidgetDescription, paletteItems, search, symbolItems, t])

  const setMode = (nextMode: DesignerSidebarMode) => {
    setInternalMode(nextMode)
    onModeChange?.(nextMode)
  }

  const toggleCategory = (category: string) => {
    setCollapsedCategories((current) => {
      const next = new Set(current)
      if (next.has(category)) next.delete(category)
      else next.add(category)
      return next
    })
  }

  const triggerWidgetClick = useCallback(
    (item: DesignerPaletteItem, timeStamp?: number) => {
      const now = timeStamp ?? Date.now()
      if (now - lastClickTimestampRef.current < 250) return
      lastClickTimestampRef.current = now
      onWidgetClick?.(item)
    },
    [onWidgetClick],
  )

  const handleDragStart = useCallback(
    (event: DragEvent<HTMLButtonElement>, item: DesignerPaletteItem) => {
      dragSessionRef.current = {
        item,
        startX: event.clientX,
        startY: event.clientY,
        startTime: event.timeStamp,
        movedFar: false,
      }
      event.dataTransfer.setData(DESIGNER_WIDGET_MIME, getDragPayload(item))
      // Keep application/json for compatibility with the canvas drop handler.
      event.dataTransfer.setData('application/json', getDragPayload(item))
      event.dataTransfer.effectAllowed = 'copy'
      onWidgetDragStart?.(event, item)
    },
    [onWidgetDragStart],
  )

  const handleDrag = useCallback((event: DragEvent<HTMLButtonElement>) => {
    const session = dragSessionRef.current
    if (session && (event.clientX !== 0 || event.clientY !== 0)) {
      if (Math.hypot(event.clientX - session.startX, event.clientY - session.startY) >= 8) {
        session.movedFar = true
      }
    }
  }, [])

  const handleDragEnd = useCallback(
    (event: DragEvent<HTMLButtonElement>, item: DesignerPaletteItem) => {
      const session = dragSessionRef.current
      dragSessionRef.current = null
      if (!session) return

      if (event.clientX !== 0 || event.clientY !== 0) {
        if (Math.hypot(event.clientX - session.startX, event.clientY - session.startY) >= 8) {
          session.movedFar = true
        }
      }

      if (event.dataTransfer?.dropEffect === 'copy' || event.dataTransfer?.dropEffect === 'move') {
        session.movedFar = true
      }

      // If the mouse did not move far during the drag gesture and was not dropped on a valid drop target,
      // this was a click intent where the browser initiated an HTML5 drag and suppressed the native click event.
      const isClickIntent =
        !session.movedFar && (event.dataTransfer?.dropEffect === 'none' || !event.dataTransfer?.dropEffect)
      if (isClickIntent) {
        triggerWidgetClick(item, event.timeStamp)
      }
    },
    [triggerWidgetClick],
  )

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>, item: DesignerPaletteItem) => {
    if (
      disabled ||
      !event.isPrimary ||
      event.button !== 0 ||
      pointerInteractionRef.current ||
      (event.pointerType !== 'touch' && event.pointerType !== 'pen')
    )
      return
    event.currentTarget.setPointerCapture(event.pointerId)
    pointerInteractionRef.current = {
      pointerId: event.pointerId,
      item,
      startClientX: event.clientX,
      startClientY: event.clientY,
      dragging: false,
    }
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const interaction = pointerInteractionRef.current
    if (!interaction || interaction.pointerId !== event.pointerId) return
    if (
      !interaction.dragging &&
      Math.hypot(event.clientX - interaction.startClientX, event.clientY - interaction.startClientY) >= 8
    ) {
      interaction.dragging = true
      setDragGhostItem(interaction.item)
    }
    if (!interaction.dragging) return
    event.preventDefault()
    dragGhostPointRef.current = { x: event.clientX, y: event.clientY }
    if (dragGhostFrameRef.current === null) dragGhostFrameRef.current = window.requestAnimationFrame(placeDragGhost)
  }

  const finishPointerInteraction = (event: ReactPointerEvent<HTMLButtonElement>, cancelled = false) => {
    const interaction = pointerInteractionRef.current
    if (!interaction || interaction.pointerId !== event.pointerId) return
    pointerInteractionRef.current = null
    if (dragGhostFrameRef.current !== null) {
      window.cancelAnimationFrame(dragGhostFrameRef.current)
      dragGhostFrameRef.current = null
    }
    setDragGhostItem(null)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    if (!cancelled && !interaction.dragging) {
      triggerWidgetClick(interaction.item)
    }
    if (!cancelled && interaction.dragging) {
      event.preventDefault()
      suppressNextClickRef.current = true
      onWidgetPointerDrop?.(interaction.item, { clientX: event.clientX, clientY: event.clientY })
    }
  }

  const handleWidgetClick = (item: DesignerPaletteItem) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false
      return
    }
    triggerWidgetClick(item)
  }

  return (
    <aside
      className={cn(
        'flex h-full w-72 shrink-0 flex-col border-r border-slate-200/80 bg-white text-xs text-slate-800 shadow-xs dark:border-slate-800/80 dark:bg-[#080e1a] dark:text-slate-200',
        className,
      )}
    >
      {!hideModeTabs && (
        <div
          role="tablist"
          aria-label={t('designer.sidebar.modeTabsAria')}
          className="flex shrink-0 items-center border-b border-slate-200/80 bg-slate-50/70 px-1 dark:border-slate-800/80 dark:bg-[#09101d]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'widgets' || mode === 'components'}
            onClick={() => setMode('widgets')}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 border-b-2 py-2.5 font-semibold transition',
              mode === 'widgets' || mode === 'components'
                ? 'border-blue-600 bg-blue-50 text-blue-600 dark:border-blue-500 dark:bg-blue-600/15 dark:text-blue-300'
                : 'border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/40 dark:hover:text-white',
            )}
          >
            <Blocks size={14} aria-hidden="true" />
            {t('designer.sidebar.widgets')}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title={t('designer.sidebar.collapseSidebar')}
              aria-label={t('designer.sidebar.collapseSidebar')}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <PanelLeftClose size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {mode === 'widgets' || mode === 'components' || !jsonValue || !onJsonSave ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="shrink-0 border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-[#09101d]">
            <div className="flex h-8.5 items-center gap-2 border-b border-slate-200 px-2.5 dark:border-slate-800">
              <Blocks size={16} className="text-sky-500" aria-hidden="true" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{t('designer.sidebar.widgetList')}</p>
            </div>

            <div className="relative p-1.5">
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('designer.sidebar.findWidgets')}
                aria-label={t('designer.sidebar.findWidgets')}
                startIcon={<Search size={14} />}
                disabled={disabled}
                className="h-8 pl-8 pr-8 text-xs"
              />
              {search && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setSearch('')}
                  aria-label={t('designer.sidebar.clearSearch')}
                  className="absolute right-2.5 top-1/2 h-6 w-6 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X size={13} aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto py-1 pb-8 sm:pb-10 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))]">
            {Object.keys(groupedItems).length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200/90 p-6 text-center text-xs dark:border-slate-800">
                <p className="text-slate-500 dark:text-slate-400">{t('designer.sidebar.noWidgetFound')}</p>
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="mt-2 text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                  >
                    {t('designer.sidebar.clearFilter')}
                  </button>
                )}
              </div>
            ) : (
              <div role="tree" aria-label={t('designer.sidebar.widgetsLabel')} className="space-y-1.5 px-2">
                {Object.entries(groupedItems).map(([category, items]) => {
                  const collapsed = !search && collapsedCategories.has(category)
                  return (
                    <section
                      key={category}
                      aria-label={getCategoryLabel(category)}
                      role="treeitem"
                      aria-expanded={!collapsed}
                      className="transition-colors"
                    >
                      {/* Title / Category Header */}
                      <button
                        type="button"
                        onClick={() => toggleCategory(category)}
                        className="flex h-8 w-full items-center gap-1.5 rounded-md px-1 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        <span className="flex size-4.5 items-center justify-center text-slate-400">
                          {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm font-bold text-slate-800 dark:text-slate-100">
                          {getCategoryLabel(category)}
                        </span>
                        <span className="ml-auto pr-1 text-xs font-mono font-medium text-muted-foreground">
                          {items.length}
                        </span>
                      </button>

                      {/* Level 1 List with Tree Line & Connector Dots */}
                      {!collapsed && (
                        <div role="group" className="relative mt-0.5">
                          {items.map((item, index) => {
                            const isLast = index === items.length - 1
                            const localizedLabel = getWidgetLabel(item)
                            const localizedItem = item.symbolId
                              ? item
                              : {
                                  ...item,
                                  label: localizedLabel,
                                  defaultConfig: localizeWidgetDefaults(
                                    item.type,
                                    item.defaultConfig,
                                    t,
                                    item.paletteId,
                                  ),
                                }
                            const symbolId = item.symbolId
                            return (
                              <div
                                key={symbolId ?? item.paletteId ?? item.type}
                                className="group/item relative flex w-full items-center py-0.5"
                              >
                                {/* Tree vertical line segment - stops at dot for last item */}
                                <span
                                  aria-hidden="true"
                                  className={cn(
                                    'pointer-events-none absolute left-[11px] w-px bg-slate-200 dark:bg-slate-700/80',
                                    isLast ? 'top-0 h-1/2' : 'inset-y-0',
                                  )}
                                />

                                {/* Tree branch horizontal connector */}
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute left-[11px] top-1/2 h-px w-2.5 -translate-y-1/2 bg-slate-200 dark:bg-slate-700/80"
                                />

                                {/* Tree dot */}
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute left-[8.5px] top-1/2 size-1.5 -translate-y-1/2 rounded-full border border-background bg-slate-300 transition-all duration-150 group-hover/item:scale-125 group-hover/item:bg-primary group-hover/item:ring-2 group-hover/item:ring-primary/20 dark:bg-slate-600"
                                />

                                {/* Item Button */}
                                <button
                                  type="button"
                                  role="treeitem"
                                  draggable={!disabled}
                                  disabled={disabled}
                                  onDragStart={(event) => handleDragStart(event, localizedItem)}
                                  onDrag={handleDrag}
                                  onDragEnd={(event) => handleDragEnd(event, localizedItem)}
                                  onPointerDown={(event) => handlePointerDown(event, localizedItem)}
                                  onPointerMove={handlePointerMove}
                                  onPointerUp={(event) => finishPointerInteraction(event)}
                                  onPointerCancel={(event) => finishPointerInteraction(event, true)}
                                  onClick={() => handleWidgetClick(localizedItem)}
                                  title={
                                    getWidgetDescription(item) ||
                                    t('designer.sidebar.dragWidgetHint', { label: localizedLabel })
                                  }
                                  className="relative ml-5 flex h-8 w-[calc(100%-20px)] touch-pan-y cursor-grab items-center gap-2 rounded-md px-1.5 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/60 active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <span className="pointer-events-none flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-input/60 bg-muted/40 overflow-hidden text-slate-600 transition-colors group-hover/item:border-primary/40 group-hover/item:bg-primary/5 dark:text-slate-300">
                                    <WidgetVisualPreview item={item} />
                                  </span>
                                  <span className="pointer-events-none min-w-0 flex-1 truncate text-[11px] font-bold tracking-tight text-slate-700 transition-colors group-hover/item:text-primary dark:text-slate-200 dark:group-hover/item:text-primary">
                                    {localizedLabel}
                                  </span>
                                </button>

                                {/* Symbol actions if symbol */}
                                {symbolId && onSymbolAction && (
                                  <div className="absolute right-1 hidden items-center gap-0.5 group-hover/item:flex group-focus-within/item:flex">
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      className="h-6 w-6"
                                      aria-label={t('designer.tagArray.openFor', { name: item.label })}
                                      title={t('designer.tagArray.open')}
                                      onClick={() => onSymbolAction(symbolId, 'repeat')}
                                    >
                                      <LayoutGrid size={12} />
                                    </Button>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      className="h-6 w-6 text-muted-foreground hover:text-destructive"
                                      aria-label={t('designer.symbols.deleteNamed', { name: item.label })}
                                      title={t('designer.symbols.delete')}
                                      onClick={() => onSymbolAction(symbolId, 'delete')}
                                    >
                                      <Trash2 size={12} />
                                    </Button>
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </section>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <JsonEditorPanel
          value={jsonValue}
          focusWidgetId={selectedWidgetId}
          documentDirty={documentDirty}
          onSave={onJsonSave}
          validate={validateJson}
          disabled={disabled}
          saving={savingJson}
        />
      )}
      {dragGhostItem &&
        createPortal(
          <div
            ref={dragGhostRef}
            aria-hidden="true"
            className="pointer-events-none fixed left-0 top-0 z-[200] flex items-center gap-1.5 rounded-md border border-sky-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-800 shadow-lg will-change-transform dark:border-sky-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <span className="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden text-slate-600 dark:text-slate-300">
              <WidgetVisualPreview item={dragGhostItem} />
            </span>
            <span className="whitespace-nowrap">{dragGhostItem.label}</span>
          </div>,
          document.body,
        )}
    </aside>
  )
}
