import {
  ArrowDown,
  ArrowUp,
  BringToFront,
  CheckSquare2,
  ChevronDown,
  ChevronRight,
  Circle,
  CircleDot,
  Cog,
  Container,
  Fan,
  Folder,
  Gauge,
  Image as ImageIcon,
  MoreVertical,
  RadioTower,
  RotateCw,
  Search,
  SendToBack,
  Triangle,
  Type,
  X,
} from 'lucide-react'
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/common/components/ui/dropdown-menu'
import { Input } from '@/common/components/ui/input'
import { useVirtualRows } from '@/hooks'
import { cn } from '@/utils/cn'
import { useShallow } from 'zustand/react/shallow'
import { useDesignerCommands } from '../hooks/useDesignerCommands'
import { useDesignerActions, useDesignerStore } from '../stores/designer.store'
import { SelectionMenuItems } from './inspector/InspectorSelectionHeader'
import { layerPlacementPatches, siblingLayerOrderPatches, type LayerOrder } from '../utils/widget-arrange.utils'
import {
  SCREEN_ROOT_ID,
  buildLayerIndex,
  filterLayerRoots,
  flattenLayerTree,
  isDescendantOf,
  type LayerTreeRow,
} from '../utils/layer-tree.utils'

type DropEdge = 'before' | 'after' | 'inside'

/** Every row slot is 34 px: an h-8 (32 px) row plus a 2 px gap. Must match the classes below. */
const ROW_HEIGHT = 34
const rowHeight = () => ROW_HEIGHT
/** Horizontal indent per tree level, in px. */
const LEVEL_INDENT = 28
const NO_COLLAPSED: ReadonlySet<string> = new Set()

/** x position (px) of the vertical guide line of indent `level` (1-based). */
const guideX = (level: number) => level * LEVEL_INDENT - LEVEL_INDENT / 2

/**
 * Vertical guides of the ancestors plus this row's own branch (├ or └).
 * Root widgets (depth 1) sit directly under the screen row and draw no guides.
 */
function TreeGuides({ depth, guides, isLast }: { depth: number; guides: readonly boolean[]; isLast: boolean }) {
  if (depth <= 1) return null
  const line = 'pointer-events-none absolute w-px bg-slate-200 dark:bg-slate-700/80'
  return (
    <>
      {guides.map((continues, level) =>
        continues && level > 0 ? (
          <span key={level} aria-hidden="true" className={cn(line, 'inset-y-0')} style={{ left: guideX(level + 1) }} />
        ) : null,
      )}
      <span
        aria-hidden="true"
        className={cn(line, 'top-0', isLast ? 'h-4' : 'bottom-0')}
        style={{ left: guideX(depth) }}
      />
      {/* Branch at the vertical centre of the 32 px row (top-4 = 16 px). */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-4 h-px w-3 bg-slate-200 dark:bg-slate-700/80"
        style={{ left: guideX(depth) }}
      />
    </>
  )
}

/**
 * Strips leading uppercase type code prefix if present (e.g. "REALTIME_TREND  Xu hướng nhiệt độ" -> "Xu hướng nhiệt độ")
 * to display only the clean widget name.
 */
function cleanLayerName(displayName: string): string {
  const match = displayName.match(/^[A-Z0-9_]{3,}\s+(.+)$/)
  return match ? match[1].trim() : displayName
}

/** Colored icon corresponding to the widget type matching the FINE Designer visual specs. */
function LayerTypeIcon({ type, isContainer }: { type: string; isContainer?: boolean }) {
  const t = (type || '').toUpperCase()

  if (isContainer || t === 'GROUP' || t === 'FRAME' || t === 'PANEL' || t === 'CONTAINER' || t === 'POPUP') {
    return <Folder className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" strokeWidth={1.8} />
  }

  switch (t) {
    case 'TEXT':
    case 'TEXT_INPUT':
    case 'NUMERIC_INPUT':
    case 'NUMERIC_VALUE':
      return <Type className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" strokeWidth={2} />

    case 'IMAGE':
    case 'IMAGE_CHANGER':
      return <ImageIcon className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" strokeWidth={1.8} />

    case 'LINE':
    case 'RECTANGLE':
      return (
        <svg
          className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect width="18" height="18" x="3" y="3" rx="2" />
        </svg>
      )

    case 'ELLIPSE':
    case 'CIRCLE':
      return <Circle className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" strokeWidth={1.8} />

    case 'TRIANGLE':
      return <Triangle className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" strokeWidth={1.8} />

    case 'PROGRESS_BAR':
      return (
        <svg
          className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <rect x="3" y="7" width="18" height="10" rx="5" />
        </svg>
      )

    case 'SWITCH':
    case 'TOGGLE_BUTTON':
      return (
        <svg className="h-4 w-4 shrink-0 text-emerald-500 fill-emerald-500" viewBox="0 0 24 24">
          <rect x="2" y="6" width="20" height="12" rx="6" />
          <circle cx="8" cy="12" r="4" fill="white" />
        </svg>
      )

    case 'BUTTON':
    case 'PUSH_BUTTON':
    case 'POPUP_BUTTON':
    case 'ROCKER_BUTTON':
    case 'NAVIGATION_BUTTON':
      return (
        <svg
          className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <rect x="3" y="5" width="18" height="14" rx="4" />
        </svg>
      )

    case 'REALTIME_TREND':
    case 'CHART':
    case 'AREA_CHART':
    case 'PIE_CHART':
    case 'DONUT_CHART':
    case 'SCATTER_CHART':
      return (
        <svg
          className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
          <polyline points="16 7 22 7 22 13" />
        </svg>
      )

    case 'TAG_TABLE':
    case 'DATA_TABLE':
    case 'TABLE':
      return (
        <svg
          className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <rect x="3" y="4" width="18" height="16" rx="3" />
          <line x1="3" y1="9" x2="21" y2="9" />
          <line x1="3" y1="14" x2="21" y2="14" />
        </svg>
      )

    case 'MOTOR':
      return <Cog className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" strokeWidth={1.8} />

    case 'PUMP':
      return <RotateCw className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" strokeWidth={1.8} />

    case 'VALVE':
      return <RadioTower className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" strokeWidth={1.8} />

    case 'FAN':
      return <Fan className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" strokeWidth={1.8} />

    case 'TANK':
      return <Container className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" strokeWidth={1.8} />

    case 'GAUGE':
    case 'LINEAR_GAUGE':
      return <Gauge className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" strokeWidth={1.8} />

    case 'CHECKBOX':
    case 'CHECKBOX_GROUP':
      return <CheckSquare2 className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" strokeWidth={1.8} />

    case 'RADIO':
    case 'RADIO_GROUP':
      return <CircleDot className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" strokeWidth={1.8} />

    default:
      return (
        <svg
          className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect width="18" height="18" x="3" y="3" rx="2" />
        </svg>
      )
  }
}

export interface DesignerLayersPanelProps {
  onZoomToWidget?: (widgetId: string) => void
}

export function DesignerLayersPanel({ onZoomToWidget }: DesignerLayersPanelProps = {}) {
  const { t } = useTranslation()
  const state = useDesignerStore(
    useShallow((s) => ({ screen: s.screen, selectedIds: s.selectedIds, widgets: s.widgets })),
  )
  const actions = useDesignerActions()
  const [search, setSearch] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<{ id: string; edge: DropEdge } | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const commands = useDesignerCommands()

  /** Opens the row menu for `id`, selecting it first unless it is part of the selection. */
  const openMenu = (id: string) => {
    if (!state.selectedIds.includes(id)) actions.select([id])
    setMenuFor(id)
  }

  const layerIndex = useMemo(() => buildLayerIndex(state.widgets), [state.widgets])
  const { widgetsById } = layerIndex
  const selectedIdSet = useMemo(() => new Set(state.selectedIds), [state.selectedIds])
  const primarySelectedId = state.selectedIds[0]
  const selectedWidget = primarySelectedId ? widgetsById.get(primarySelectedId) : undefined
  const singleSelected = state.selectedIds.length === 1 ? selectedWidget : undefined

  if (renamingId && !selectedIdSet.has(renamingId)) {
    setRenamingId(null)
  }

  // Expand ancestors during render whenever selection changes to a widget
  const [prevSelectedId, setPrevSelectedId] = useState<string | undefined>(primarySelectedId)
  if (primarySelectedId !== prevSelectedId) {
    setPrevSelectedId(primarySelectedId)
    if (selectedWidget) {
      const ancestors = new Set<string>()
      let curr = selectedWidget.parentWidgetId ? widgetsById.get(selectedWidget.parentWidgetId) : undefined
      while (curr) {
        ancestors.add(curr.id)
        curr = curr.parentWidgetId ? widgetsById.get(curr.parentWidgetId) : undefined
      }

      setCollapsed((prev) => {
        let changed = false
        const next = new Set(prev)
        if (next.has(SCREEN_ROOT_ID)) {
          next.delete(SCREEN_ROOT_ID)
          changed = true
        }
        for (const ancestorId of ancestors) {
          if (next.has(ancestorId)) {
            next.delete(ancestorId)
            changed = true
          }
        }
        return changed ? next : prev
      })
    }
  }

  // Typing stays responsive on large screens: the tree is re-filtered at lower priority.
  const deferredSearch = useDeferredValue(search)
  const searching = deferredSearch.trim().length > 0
  const { rows, indexById } = useMemo(
    () =>
      flattenLayerTree(layerIndex, filterLayerRoots(layerIndex, deferredSearch), searching ? NO_COLLAPSED : collapsed),
    [collapsed, deferredSearch, layerIndex, searching],
  )
  const isScreenRootCollapsed = !searching && collapsed.has(SCREEN_ROOT_ID)
  const showEmptyMessage = !isScreenRootCollapsed && rows.length === 1

  // Only the rows in view are mounted, so thousands of widgets scroll like thirty.
  const {
    scrollRef,
    onScroll,
    totalHeight,
    rows: windowRows,
    scrollToIndex,
  } = useVirtualRows({ count: rows.length, rowHeight, overscan: 10 })
  const listRef = useRef<HTMLDivElement | null>(null)
  const setListRef = useCallback(
    (node: HTMLDivElement | null) => {
      listRef.current = node
      scrollRef(node)
    },
    [scrollRef],
  )

  // Scroll the selected layer into view, then focus it once it is mounted.
  const selectedRowIndex = primarySelectedId ? indexById.get(primarySelectedId) : undefined
  useEffect(() => {
    if (selectedRowIndex === undefined) return
    scrollToIndex(selectedRowIndex)
  }, [scrollToIndex, selectedRowIndex])
  const focusedSelectionRef = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!primarySelectedId || focusedSelectionRef.current === primarySelectedId) return
    const button = listRef.current?.querySelector<HTMLButtonElement>(
      `[data-layer-id="${CSS.escape(primarySelectedId)}"] [data-layer-button]`,
    )
    if (!button) return
    focusedSelectionRef.current = primarySelectedId
    button.focus({ preventScroll: true })
  })

  // A dragged row can scroll out of the window and unmount, so its own dragend never fires.
  useEffect(() => {
    if (!draggedId) return
    const reset = () => {
      setDraggedId(null)
      setDropTarget(null)
    }
    document.addEventListener('dragend', reset)
    document.addEventListener('drop', reset)
    return () => {
      document.removeEventListener('dragend', reset)
      document.removeEventListener('drop', reset)
    }
  }, [draggedId])

  const orderAvailable = useMemo(() => {
    const available = (order: LayerOrder) =>
      singleSelected ? siblingLayerOrderPatches(state.widgets, singleSelected.id, order).length > 0 : false
    return {
      front: available('front'),
      forward: available('forward'),
      backward: available('backward'),
      back: available('back'),
    }
  }, [singleSelected, state.widgets])

  const toggleCollapsed = (id: string) => {
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const reorderLayer = (targetId: string, edge: DropEdge) => {
    if (!draggedId || draggedId === targetId) return
    const dragged = widgetsById.get(draggedId)
    const target = widgetsById.get(targetId)
    if (!dragged || !target) return

    // Prevent cycle if dragging a container into its own descendant
    if (isDescendantOf(targetId, draggedId, widgetsById)) return

    // The tree lists front-most first: "before" a row means in front of it. The dragged
    // widget moves with its children, so a container never ends up above its own children.
    const patches =
      edge === 'inside'
        ? layerPlacementPatches(state.widgets, dragged.id, { parentWidgetId: target.id, edge: 'top' })
        : layerPlacementPatches(
            state.widgets,
            dragged.id,
            edge === 'before'
              ? { parentWidgetId: target.parentWidgetId ?? null, above: target.id }
              : { parentWidgetId: target.parentWidgetId ?? null, below: target.id },
          )
    if (patches.length) actions.applyChanges({ patches })
    if (edge === 'inside') {
      // Auto expand the target container so the dropped child is visible
      setCollapsed((prev) => {
        const next = new Set(prev)
        next.delete(target.id)
        return next
      })
    }
  }

  const arrangeSelected = (order: LayerOrder) => {
    if (!singleSelected) return
    const patches = siblingLayerOrderPatches(state.widgets, singleSelected.id, order)
    if (patches.length) actions.applyChanges({ patches })
  }

  const endDrag = () => {
    setDraggedId(null)
    setDropTarget(null)
  }

  const renderWidgetRow = (row: Extract<LayerTreeRow, { kind: 'widget' }>) => {
    const { widget, depth, isContainer, hasChildren, collapsed: isCollapsed } = row
    const isSelected = selectedIdSet.has(widget.id)
    const isDragging = draggedId === widget.id
    const displayName = cleanLayerName(widget.name || t(`designer.palette.items.${widget.type}`, widget.type))

    const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
      if (!draggedId || draggedId === widget.id) return
      if (isDescendantOf(widget.id, draggedId, widgetsById)) return

      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
      const rect = event.currentTarget.getBoundingClientRect()
      const relativeY = event.clientY - rect.top
      const height = rect.height

      if (isContainer) {
        if (relativeY < height * 0.25) {
          setDropTarget({ id: widget.id, edge: 'before' })
        } else if (relativeY > height * 0.75) {
          setDropTarget({ id: widget.id, edge: 'after' })
        } else {
          setDropTarget({ id: widget.id, edge: 'inside' })
        }
      } else {
        setDropTarget({
          id: widget.id,
          edge: relativeY < height * 0.5 ? 'before' : 'after',
        })
      }
    }

    return (
      <div className="relative h-full select-none" data-layer-id={widget.id}>
        <TreeGuides depth={depth} guides={row.guides} isLast={row.isLast} />

        {/* Widget Row */}
        <div
          id={`layer-node-${widget.id}`}
          style={{ marginLeft: depth * LEVEL_INDENT }}
          draggable
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = 'move'
            event.dataTransfer.setData('text/plain', widget.id)
            setDraggedId(widget.id)
          }}
          onDragOver={handleDragOver}
          onDrop={(event) => {
            event.preventDefault()
            if (dropTarget?.id === widget.id) reorderLayer(widget.id, dropTarget.edge)
            endDrag()
          }}
          onDragEnd={endDrag}
          onContextMenu={(event) => {
            event.preventDefault()
            openMenu(widget.id)
          }}
          onClick={(e) => {
            actions.select([widget.id], e.shiftKey || e.ctrlKey || e.metaKey)
            onZoomToWidget?.(widget.id)
          }}
          className={cn(
            'group relative flex h-8 items-center justify-between gap-1.5 rounded-lg px-2 text-left transition-colors cursor-pointer',
            isSelected
              ? 'bg-blue-100 text-blue-950 dark:bg-blue-900/60 dark:text-blue-50 font-medium'
              : 'text-slate-700 hover:bg-slate-100/70 dark:text-slate-300 dark:hover:bg-slate-850/50',
            isDragging && 'opacity-40',
            dropTarget?.id === widget.id &&
              dropTarget.edge === 'before' &&
              'before:absolute before:inset-x-1 before:top-0 before:h-0.5 before:bg-blue-500',
            dropTarget?.id === widget.id &&
              dropTarget.edge === 'after' &&
              'after:absolute after:inset-x-1 after:bottom-0 after:h-0.5 after:bg-blue-500',
            dropTarget?.id === widget.id &&
              dropTarget.edge === 'inside' &&
              'ring-2 ring-blue-500 bg-blue-50/70 dark:bg-blue-900/40',
          )}
        >
          {/* Left: Chevron toggle + Widget Type Icon + Name */}
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {hasChildren || isContainer ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={(e) => {
                  e.stopPropagation()
                  toggleCollapsed(widget.id)
                }}
                className="h-5 w-5 shrink-0 rounded-md text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
                title={isCollapsed ? t('designer.layers.expandGroup') : t('designer.layers.collapseGroup')}
                aria-label={isCollapsed ? t('designer.layers.expandGroup') : t('designer.layers.collapseGroup')}
                aria-expanded={!isCollapsed}
              >
                {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
              </Button>
            ) : null}

            {/* Widget Icon by Type */}
            <LayerTypeIcon type={widget.type} isContainer={isContainer} />

            {/* Item Name */}
            {renamingId === widget.id ? (
              <LayerNameInput
                initial={widget.name ?? ''}
                placeholder={displayName}
                label={t('designer.inspector.header.widgetName')}
                onDone={(name) => {
                  setRenamingId(null)
                  if (name !== null && name.trim() !== (widget.name ?? ''))
                    actions.updateWidget(widget.id, { name: name.trim() || undefined })
                }}
              />
            ) : (
              <Button
                type="button"
                data-layer-button
                variant="ghost"
                size="xs"
                onDoubleClick={(e) => {
                  e.stopPropagation()
                  actions.select([widget.id])
                  setRenamingId(widget.id)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'F2') {
                    e.preventDefault()
                    e.stopPropagation()
                    actions.select([widget.id])
                    setRenamingId(widget.id)
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  actions.select([widget.id], e.shiftKey || e.ctrlKey || e.metaKey)
                  onZoomToWidget?.(widget.id)
                }}
                onFocus={() => {
                  if (!selectedIdSet.has(widget.id)) {
                    actions.select([widget.id])
                    onZoomToWidget?.(widget.id)
                  }
                }}
                aria-pressed={isSelected}
                className="h-auto min-w-0 flex-1 justify-start rounded-md p-0 text-left font-normal hover:bg-transparent active:scale-100"
              >
                <span
                  className={cn(
                    'truncate text-[11px] font-semibold leading-tight',
                    isSelected ? 'text-blue-950 dark:text-blue-100' : 'text-slate-800 dark:text-slate-200',
                  )}
                >
                  {displayName}
                </span>
              </Button>
            )}
          </div>

          {/* Right side: 3-dot dropdown menu (⋮) */}
          <div className="flex items-center shrink-0">
            <DropdownMenu
              open={menuFor === widget.id}
              modal={false}
              onOpenChange={(open) => setMenuFor(open ? widget.id : null)}
            >
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t('designer.layers.moreActions', { name: displayName })}
                  onClick={(e) => {
                    e.stopPropagation()
                    openMenu(widget.id)
                  }}
                  className={cn(
                    'h-6 w-6 rounded-md text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200',
                    menuFor === widget.id ? 'text-foreground bg-accent' : '',
                  )}
                >
                  <MoreVertical size={14} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52" onClick={(e) => e.stopPropagation()}>
                <SelectionMenuItems commands={commands} onRename={() => setRenamingId(widget.id)} />
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    )
  }

  const renderScreenRow = () => (
    <div
      className={cn(
        'group relative flex h-8 w-full items-center justify-between gap-1.5 rounded-lg px-2 text-left transition-colors cursor-pointer',
        'hover:bg-slate-100/70 dark:hover:bg-slate-850/50 text-slate-800 dark:text-slate-200',
      )}
      onClick={actions.clearSelection}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={(e) => {
            e.stopPropagation()
            toggleCollapsed(SCREEN_ROOT_ID)
          }}
          aria-expanded={!isScreenRootCollapsed}
          className="h-5 w-5 shrink-0 rounded-md text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
          aria-label={isScreenRootCollapsed ? t('designer.layers.expandScreen') : t('designer.layers.collapseScreen')}
          title={isScreenRootCollapsed ? t('designer.layers.expandScreen') : t('designer.layers.collapseScreen')}
        >
          {isScreenRootCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
        </Button>
        {/* Screen Monitor Icon: Blue outline rounded square */}
        <svg
          className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect width="18" height="18" x="3" y="3" rx="3" />
        </svg>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={(e) => {
            e.stopPropagation()
            actions.clearSelection()
          }}
          className="block h-auto min-w-0 flex-1 truncate rounded-md p-0 text-left text-[11px] font-semibold text-slate-800 dark:text-slate-200 hover:bg-transparent active:scale-100"
          title={state.screen?.name || t('designer.properties.screen')}
        >
          Screen - {state.screen?.name || 'Trang 1'}
        </Button>
      </div>
      <div className="flex items-center shrink-0">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={(e) => {
            e.stopPropagation()
            actions.clearSelection()
          }}
          className="h-6 w-6 rounded-md text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
        >
          <MoreVertical size={14} />
        </Button>
      </div>
    </div>
  )

  const renderRow = (row: LayerTreeRow) => {
    if (row.kind === 'screen') return renderScreenRow()
    if (row.kind === 'widget') return renderWidgetRow(row)
    return (
      <div className="relative h-full select-none">
        <TreeGuides depth={row.depth} guides={row.guides} isLast />
        <div
          className="flex h-8 items-center pl-1 text-[11px] italic text-slate-400 dark:text-slate-500"
          style={{ marginLeft: row.depth * LEVEL_INDENT }}
        >
          {t('designer.layers.noChildWidgets')}
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col bg-background">
      {/* Search Input */}
      <div className="shrink-0 border-b border-border p-2.5">
        <div className="relative">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('designer.layers.searchPlaceholder')}
            aria-label={t('designer.layers.searchPlaceholder')}
            startIcon={<Search size={14} className="text-slate-400" />}
            className="h-8 pl-8 pr-8 text-xs rounded-lg border-slate-200 dark:border-slate-800"
          />
          {search && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setSearch('')}
              aria-label={t('designer.sidebar.clearSearch')}
              className="absolute right-1 top-1/2 h-6 w-6 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X size={12} aria-hidden="true" />
            </Button>
          )}
        </div>
        {singleSelected && (
          <div
            role="toolbar"
            aria-label={t('designer.layers.orderToolbar', {
              name: singleSelected.name || t(`designer.palette.items.${singleSelected.type}`, singleSelected.type),
            })}
            className="mt-2 flex items-center justify-between gap-2"
          >
            <span className="truncate text-[11px] font-medium text-muted-foreground">{t('designer.layers.order')}</span>
            <div className="flex shrink-0 items-center gap-0.5">
              {(
                [
                  { order: 'front', label: t('designer.canvas.bringToFront'), icon: BringToFront },
                  { order: 'forward', label: t('designer.tools.bringForward'), icon: ArrowUp },
                  { order: 'backward', label: t('designer.tools.sendBackward'), icon: ArrowDown },
                  { order: 'back', label: t('designer.canvas.sendToBack'), icon: SendToBack },
                ] as const
              ).map(({ order, label, icon: Icon }) => (
                <Button
                  key={order}
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={label}
                  title={label}
                  disabled={!orderAvailable[order]}
                  onClick={() => arrangeSelected(order)}
                  className="text-muted-foreground hover:text-foreground"
                >
                  <Icon size={14} />
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Tree Hierarchy Content */}
      <div
        ref={setListRef}
        onScroll={onScroll}
        className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-8 sm:pb-10 font-sans [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))]"
      >
        {/* Only the rows in view are mounted; the spacer keeps the full scroll height. */}
        <div className="relative w-full" style={{ height: totalHeight }}>
          {windowRows.map(({ index, top }) => (
            <div key={rows[index].key} className="absolute inset-x-0" style={{ top, height: ROW_HEIGHT }}>
              {renderRow(rows[index])}
            </div>
          ))}
        </div>
        {showEmptyMessage && (
          <div className="py-6 pr-2 text-center text-xs text-slate-400">
            {searching
              ? t('designer.layers.noMatchForQuery', { search: deferredSearch })
              : t('designer.layers.noWidgetsOnScreen')}
          </div>
        )}
      </div>
    </div>
  )
}

/** Inline rename of a layer: Enter, blur or click outside saves, Escape cancels (`null`). */
function LayerNameInput({
  initial,
  placeholder,
  label,
  onDone,
}: {
  initial: string
  placeholder: string
  label: string
  onDone: (name: string | null) => void
}) {
  const [value, setValue] = useState(initial)
  const inputRef = useRef<HTMLInputElement>(null)
  const doneRef = useRef(false)

  const finish = useCallback(
    (name: string | null) => {
      if (doneRef.current) return
      doneRef.current = true
      onDone(name)
    },
    [onDone],
  )

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (inputRef.current && !inputRef.current.contains(event.target as Node)) {
        finish(inputRef.current.value)
      }
    }
    window.addEventListener('pointerdown', handlePointerDown, { capture: true })
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, { capture: true })
    }
  }, [finish])

  return (
    <input
      ref={inputRef}
      autoFocus
      aria-label={label}
      value={value}
      placeholder={placeholder}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setValue(event.target.value)}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === 'Enter') finish(value)
        if (event.key === 'Escape') finish(null)
      }}
      onBlur={() => finish(inputRef.current ? inputRef.current.value : value)}
      className="h-6 min-w-0 flex-1 rounded-md border border-primary bg-field px-1.5 text-[11px] font-semibold text-foreground outline-none"
    />
  )
}
