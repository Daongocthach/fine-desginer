import { SidebarPanelTitle } from '@/common/components/ui/sidebar-panel'
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import {
  Activity,
  ChartSpline,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock3,
  Image as ImageIcon,
  LayoutGrid,
  PanelLeftClose,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { Button, buttonVariants } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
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
        <div className="flex h-5 w-14 items-center justify-center rounded bg-primary px-1 text-3xs font-semibold text-primary-foreground shadow-xs">
          {t('designer.palette.preview.button')}
        </div>
      )
    case 'PUSH_BUTTON':
      return (
        <div className="flex h-5 w-14 items-center justify-center rounded bg-primary px-1 text-3xs font-bold text-primary-foreground shadow-xs">
          {t('widgets.defaults.PUSH_BUTTON.text')}
        </div>
      )
    case 'TOGGLE_BUTTON':
      return (
        <div className="flex h-5 w-14 items-center justify-center rounded bg-success px-1 text-3xs font-semibold text-success-foreground shadow-xs">
          {t('widgets.states.running')}
        </div>
      )
    case 'SWITCH':
      return (
        <div className="flex items-center gap-1">
          <div className="relative h-3.5 w-6 rounded-full bg-success p-0.5 shadow-2xs">
            <div className="ml-auto h-2.5 w-2.5 rounded-full bg-success-foreground shadow-xs" />
          </div>
        </div>
      )
    case 'INPUT':
      return (
        <div className="flex h-5 w-14 items-center justify-between rounded border border-border bg-card px-1 font-mono text-3xs text-foreground shadow-2xs">
          <span>50%</span>
          <div className="flex flex-col text-muted-foreground" aria-hidden="true">
            <ChevronUp size={6} strokeWidth={3} />
            <ChevronDown size={6} strokeWidth={3} />
          </div>
        </div>
      )
    case 'NAVIGATION_BUTTON':
      return (
        <div className="flex h-5 w-14 items-center justify-between rounded border border-border bg-card px-1.5 text-3xs font-medium text-foreground shadow-2xs">
          <span>{t('designer.palette.preview.navigation')}</span>
          <span className="text-3xs text-primary">›</span>
        </div>
      )
    case 'PROGRESS_BAR':
      return (
        <div className="flex h-5 w-14 flex-col justify-center gap-0.5">
          <div className="flex justify-between text-3xs font-mono leading-none text-muted-foreground">
            <span>87%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-border">
            <div className="h-full w-[87%] rounded-full bg-primary" />
          </div>
        </div>
      )
    case 'DATETIME':
      return (
        <div className="flex items-center gap-1 rounded border border-border bg-muted px-1 py-0.5 font-mono text-3xs font-bold text-foreground shadow-2xs">
          <Clock3 size={9} className="text-primary" />
          <span>12:45</span>
        </div>
      )
    case 'CHART':
      return (
        <div className="flex h-5 w-11 items-end justify-center gap-1 border-b border-border pb-0.5">
          <div className="h-2 w-1.5 rounded-t-xs bg-primary/60" />
          <div className="h-4 w-1.5 rounded-t-xs bg-primary" />
          <div className="h-2.5 w-1.5 rounded-t-xs bg-primary/80" />
        </div>
      )
    case 'REALTIME_TREND':
      return (
        <div className="flex h-5 w-11 items-center justify-center text-primary">
          <ChartSpline size={18} />
        </div>
      )
    case 'TAG_TABLE':
    case 'DATA_TABLE':
      return (
        <div className="flex h-5 w-11 flex-col justify-center gap-0.5 rounded border border-border bg-card p-0.5 shadow-2xs">
          <div className="h-1 w-full rounded-2xs bg-primary/40" />
          <div className="h-0.5 w-full rounded-2xs bg-border" />
          <div className="h-0.5 w-full rounded-2xs bg-border" />
        </div>
      )
    case 'TEXT':
      return (
        <div className="flex h-5 items-center justify-center text-xs font-bold text-foreground">
          Aa {t('widgets.defaults.TEXT.text')}
        </div>
      )
    case 'IMAGE':
      return (
        <div className="flex h-5 w-10 items-center justify-center rounded border border-dashed border-border bg-muted/80 text-muted-foreground">
          <ImageIcon size={13} />
        </div>
      )
    case 'ICON':
      return (
        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Activity size={13} />
        </div>
      )
    case 'RECTANGLE':
      return <div className="h-4.5 w-10 rounded border border-muted-foreground/50 bg-muted shadow-2xs" />
    case 'ELLIPSE':
    case 'CIRCLE':
      return <div className="h-5 w-5 rounded-full border border-muted-foreground/50 bg-muted shadow-2xs" />
    case 'LINE':
      return (
        <div className="flex h-5 w-10 items-center justify-center">
          <div className="h-0.5 w-full rounded-full bg-muted-foreground/60" />
        </div>
      )
    case 'PANEL':
      return (
        <div className="flex h-5 w-11 flex-col rounded border border-border bg-card p-0.5 shadow-2xs">
          <div className="h-1 w-2/3 rounded-xs bg-border" />
        </div>
      )
    case 'GROUP':
      return (
        <div className="flex h-5 w-11 items-center justify-center rounded border border-dashed border-muted-foreground/50 text-3xs font-mono text-muted-foreground">
          {t('designer.palette.preview.group')}
        </div>
      )
    default:
      return (
        <div className="flex h-5 w-5 items-center justify-center rounded bg-primary/10 text-primary">
          <Icon size={14} />
        </div>
      )
  }
}

const WIDGET_PANEL_CLASS = 'flex min-h-0 flex-1 flex-col'

/** Widget list container: the tab panel of the "widgets" tab, or a plain block when the tab bar is hidden. */
function WidgetPanelRoot({ asTabPanel, children }: { asTabPanel: boolean; children: ReactNode }) {
  if (!asTabPanel) return <div className={WIDGET_PANEL_CLASS}>{children}</div>
  return (
    <TabsContent value="widgets" className={WIDGET_PANEL_CLASS}>
      {children}
    </TabsContent>
  )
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
  const showWidgetPanel = mode === 'widgets' || mode === 'components' || !jsonValue || !onJsonSave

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
        'flex h-full w-72 shrink-0 flex-col border-r border-border bg-card text-xs text-foreground',
        className,
      )}
    >
      {/* Single "widgets" tab; the JSON editor is reached through `activeMode`, not a tab. */}
      <Tabs value={showWidgetPanel ? 'widgets' : 'json'} className="min-h-0 flex-1">
        {!hideModeTabs && (
          <TabsList
            aria-label={t('designer.sidebar.modeTabsAria')}
            className="shrink-0 border-b border-border/80 bg-muted/70 px-1"
          >
            <TabsTrigger
              value="widgets"
              onClick={() => setMode('widgets')}
              className={cn(
                buttonVariants({ variant: 'ghost' }),
                'h-auto flex-1 gap-1.5 rounded-none border-b-2 py-2.5 text-xs font-semibold active:scale-100',
                mode === 'widgets' || mode === 'components'
                  ? 'border-primary bg-primary/10 text-primary hover:bg-primary/10 hover:text-primary'
                  : 'border-transparent text-foreground/80 hover:bg-accent hover:text-foreground',
              )}
            >
              <Blocks size={14} aria-hidden="true" />
              {t('designer.sidebar.widgets')}
            </TabsTrigger>
            {onClose && (
              <SimpleTooltip content={t('designer.sidebar.collapseSidebar')}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={onClose}
                  aria-label={t('designer.sidebar.collapseSidebar')}
                  className="shrink-0 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <PanelLeftClose size={15} aria-hidden="true" />
                </Button>
              </SimpleTooltip>
            )}
          </TabsList>
        )}

        {showWidgetPanel ? (
          <WidgetPanelRoot asTabPanel={!hideModeTabs}>
            <div className="shrink-0">
              <div className="flex min-h-13 shrink-0 items-center gap-2 border-b border-border px-3 py-2.5">
                <SidebarPanelTitle>{t('designer.sidebar.widgetList')}</SidebarPanelTitle>
              </div>

              <div className="relative px-3 pt-2.5 pb-2">
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder={t('designer.sidebar.findWidgets')}
                  aria-label={t('designer.sidebar.findWidgets')}
                  startIcon={<Search size={14} />}
                  disabled={disabled}
                  className="pr-8"
                />
                {search && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => setSearch('')}
                    aria-label={t('designer.sidebar.clearSearch')}
                    className="absolute right-4 top-1/2 h-6 w-6 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    <X size={13} aria-hidden="true" />
                  </Button>
                )}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto py-1 pb-8 sm:pb-10 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))]">
              {Object.keys(groupedItems).length === 0 ? (
                <div className="rounded-lg border border-dashed border-border/90 p-6 text-center text-xs">
                  <p className="text-muted-foreground">{t('designer.sidebar.noWidgetFound')}</p>
                  {search && (
                    <Button
                      type="button"
                      variant="link"
                      onClick={() => setSearch('')}
                      className="mt-2 h-auto p-0 text-2xs font-medium"
                    >
                      {t('designer.sidebar.clearFilter')}
                    </Button>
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
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => toggleCategory(category)}
                          className="h-8 w-full justify-start gap-1.5 px-1 text-left font-normal hover:bg-accent/70 active:scale-100"
                        >
                          <span className="flex size-4.5 items-center justify-center text-muted-foreground">
                            {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-xs font-semibold text-foreground">
                            {getCategoryLabel(category)}
                          </span>
                          <span className="ml-auto pr-1 text-xs font-mono font-medium text-muted-foreground">
                            {items.length}
                          </span>
                        </Button>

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
                                      'pointer-events-none absolute left-[11px] w-px bg-border',
                                      isLast ? 'top-0 h-1/2' : 'inset-y-0',
                                    )}
                                  />

                                  {/* Tree branch horizontal connector */}
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute left-[11px] top-1/2 h-px w-2.5 -translate-y-1/2 bg-border"
                                  />

                                  {/* Tree dot */}
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute left-[8.5px] top-1/2 size-1.5 -translate-y-1/2 rounded-full border border-background bg-muted-foreground/40 transition-all duration-150 group-hover/item:scale-125 group-hover/item:bg-primary group-hover/item:ring-2 group-hover/item:ring-primary/20"
                                  />

                                  {/* Item Button */}
                                  <SimpleTooltip
                                    content={
                                      getWidgetDescription(item) ||
                                      t('designer.sidebar.dragWidgetHint', { label: localizedLabel })
                                    }
                                  >
                                    <Button
                                      type="button"
                                      variant="ghost"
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
                                      className="relative ml-5 h-8 w-[calc(100%-20px)] touch-pan-y cursor-grab justify-start gap-2 px-1.5 text-left font-normal hover:bg-accent active:scale-100 active:cursor-grabbing disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                      <span className="pointer-events-none flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-input/60 bg-muted/40 overflow-hidden text-foreground/80 transition-colors group-hover/item:border-primary/40 group-hover/item:bg-primary/5">
                                        <WidgetVisualPreview item={item} />
                                      </span>
                                      <span className="pointer-events-none min-w-0 flex-1 truncate text-2xs font-bold tracking-tight text-foreground/80 transition-colors group-hover/item:text-primary">
                                        {localizedLabel}
                                      </span>
                                    </Button>
                                  </SimpleTooltip>

                                  {/* Symbol actions if symbol */}
                                  {symbolId && onSymbolAction && (
                                    <div className="absolute right-1 hidden items-center gap-0.5 group-hover/item:flex group-focus-within/item:flex">
                                      <SimpleTooltip content={t('designer.tagArray.open')}>
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon-xs"
                                          className="h-6 w-6"
                                          aria-label={t('designer.tagArray.openFor', { name: item.label })}
                                          onClick={() => onSymbolAction(symbolId, 'repeat')}
                                        >
                                          <LayoutGrid size={12} />
                                        </Button>
                                      </SimpleTooltip>
                                      <SimpleTooltip content={t('designer.symbols.delete')}>
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="icon-xs"
                                          className="h-6 w-6 text-muted-foreground hover:text-destructive"
                                          aria-label={t('designer.symbols.deleteNamed', { name: item.label })}
                                          onClick={() => onSymbolAction(symbolId, 'delete')}
                                        >
                                          <Trash2 size={12} />
                                        </Button>
                                      </SimpleTooltip>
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
          </WidgetPanelRoot>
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
      </Tabs>
      {dragGhostItem &&
        createPortal(
          <div
            ref={dragGhostRef}
            aria-hidden="true"
            className="pointer-events-none fixed left-0 top-0 z-[200] flex items-center gap-1.5 rounded-md border border-info/30 bg-card px-2.5 py-1.5 text-2xs font-medium text-foreground shadow-lg will-change-transform"
          >
            <span className="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden text-foreground/80">
              <WidgetVisualPreview item={dragGhostItem} />
            </span>
            <span className="whitespace-nowrap">{dragGhostItem.label}</span>
          </div>,
          document.body,
        )}
    </aside>
  )
}
