import {
  ArrowDown,
  ArrowUp,
  BringToFront,
  ChevronDown,
  ChevronRight,
  EyeOff,
  Folder,
  Lock,
  Monitor,
  MoreVertical,
  Search,
  SendToBack,
  X,
} from 'lucide-react'
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/common/components/ui/dropdown-menu'
import { Input } from '@/common/components/ui/input'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useVirtualRows } from '@/hooks'
import { cn } from '@/utils/cn'
import { useShallow } from 'zustand/react/shallow'
import { useDesignerCommands } from '../hooks/useDesignerCommands'
import { useDesignerActions, useDesignerStore } from '../stores/designer.store'
import { SelectionMenuItems } from './inspector/InspectorSelectionHeader'
import { widgetDisplayName } from '../utils/widget-display.utils'
import { WidgetTypeIcon } from './WidgetTypeIcon'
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
const LEVEL_INDENT = 16
const NO_COLLAPSED: ReadonlySet<string> = new Set()

/** x position (px) of the vertical guide line of indent `level` (1-based). */
const guideX = (level: number) => level * LEVEL_INDENT - LEVEL_INDENT / 2

/**
 * Vertical guides of the ancestors plus this row's own branch (├ or └).
 * Root widgets (depth 1) sit directly under the screen row and draw no guides.
 */
function TreeGuides({ depth, guides, isLast }: { depth: number; guides: readonly boolean[]; isLast: boolean }) {
  if (depth <= 1) return null
  const line = 'pointer-events-none absolute w-px bg-border'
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
        className="pointer-events-none absolute top-4 h-px w-2 bg-border"
        style={{ left: guideX(depth) }}
      />
    </>
  )
}

/** Icon of a layer: the palette icon of its widget type. */
function LayerTypeIcon({ type, isContainer, selected }: { type: string; isContainer?: boolean; selected: boolean }) {
  const className = cn('h-3.5 w-3.5 shrink-0', selected ? 'text-primary' : 'text-muted-foreground')
  return isContainer ? (
    <Folder aria-hidden="true" strokeWidth={1.9} className={className} />
  ) : (
    <WidgetTypeIcon type={type} aria-hidden="true" strokeWidth={1.9} className={className} />
  )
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

  // Shift+click selects the range from the last clicked layer; Ctrl/Cmd+click toggles one layer.
  const anchorIdRef = useRef<string | undefined>(undefined)
  const widgetRowIds = useMemo(() => rows.flatMap((row) => (row.kind === 'widget' ? [row.widget.id] : [])), [rows])
  const selectFromRow = (id: string, event: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => {
    const anchorId = anchorIdRef.current
    if (event.shiftKey && anchorId && anchorId !== id) {
      const from = widgetRowIds.indexOf(anchorId)
      const to = widgetRowIds.indexOf(id)
      if (from >= 0 && to >= 0) {
        actions.select(widgetRowIds.slice(Math.min(from, to), Math.max(from, to) + 1))
        return
      }
    }
    anchorIdRef.current = id
    if (event.ctrlKey || event.metaKey) {
      if (selectedIdSet.has(id)) actions.select(state.selectedIds.filter((selectedId) => selectedId !== id))
      else actions.select([id], true)
      return
    }
    actions.select([id])
    onZoomToWidget?.(id)
  }

  /** ↑/↓ move the selection through the visible layers, ←/→ collapse or expand a group. */
  const handleRowKeyDown = (event: KeyboardEvent<HTMLElement>, row: Extract<LayerTreeRow, { kind: 'widget' }>) => {
    const id = row.widget.id
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const position = widgetRowIds.indexOf(id)
      const nextId = widgetRowIds[position + (event.key === 'ArrowDown' ? 1 : -1)]
      if (!nextId) return
      event.preventDefault()
      event.stopPropagation()
      if (event.shiftKey) {
        actions.select([nextId], true)
      } else {
        anchorIdRef.current = nextId
        actions.select([nextId])
        onZoomToWidget?.(nextId)
      }
      const index = indexById.get(nextId)
      if (index !== undefined) scrollToIndex(index)
    } else if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && (row.hasChildren || row.isContainer)) {
      const expand = event.key === 'ArrowRight'
      if (expand === row.collapsed) {
        event.preventDefault()
        event.stopPropagation()
        toggleCollapsed(id)
      }
    }
  }

  const renderWidgetRow = (row: Extract<LayerTreeRow, { kind: 'widget' }>) => {
    const { widget, depth, isContainer, hasChildren, collapsed: isCollapsed } = row
    const isSelected = selectedIdSet.has(widget.id)
    const isDragging = draggedId === widget.id
    const displayName = widgetDisplayName(t, widget)
    const hidden = widget.visible === false
    const locked = widget.locked === true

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
          onClick={(e) => selectFromRow(widget.id, e)}
          className={cn(
            'group relative flex h-8 items-center justify-between gap-1 rounded-md pl-1 pr-1 text-left transition-colors cursor-pointer',
            isSelected ? 'bg-primary/12 text-foreground' : 'text-foreground hover:bg-accent',
            isDragging && 'opacity-40',
            dropTarget?.id === widget.id &&
              dropTarget.edge === 'before' &&
              'before:absolute before:inset-x-1 before:top-0 before:h-0.5 before:bg-primary',
            dropTarget?.id === widget.id &&
              dropTarget.edge === 'after' &&
              'after:absolute after:inset-x-1 after:bottom-0 after:h-0.5 after:bg-primary',
            dropTarget?.id === widget.id && dropTarget.edge === 'inside' && 'ring-2 ring-primary bg-primary/10',
          )}
        >
          {/* Left: Chevron toggle + Widget Type Icon + Name */}
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {hasChildren || isContainer ? (
              <SimpleTooltip
                content={isCollapsed ? t('designer.layers.expandGroup') : t('designer.layers.collapseGroup')}
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={(e) => {
                    e.stopPropagation()
                    toggleCollapsed(widget.id)
                  }}
                  className="h-5 w-4 shrink-0 text-muted-foreground hover:text-foreground"
                  aria-label={isCollapsed ? t('designer.layers.expandGroup') : t('designer.layers.collapseGroup')}
                  aria-expanded={!isCollapsed}
                >
                  {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                </Button>
              </SimpleTooltip>
            ) : (
              <span aria-hidden="true" className="w-4 shrink-0" />
            )}

            {/* Widget Icon by Type */}
            <LayerTypeIcon type={widget.type} isContainer={isContainer} selected={isSelected} />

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
                  handleRowKeyDown(e, row)
                  if (e.key === 'F2') {
                    e.preventDefault()
                    e.stopPropagation()
                    actions.select([widget.id])
                    setRenamingId(widget.id)
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  selectFromRow(widget.id, e)
                }}
                onFocus={() => {
                  if (!selectedIdSet.has(widget.id)) {
                    actions.select([widget.id])
                    onZoomToWidget?.(widget.id)
                  }
                }}
                aria-pressed={isSelected}
                className="h-auto min-w-0 flex-1 justify-start p-0 text-left font-normal hover:bg-transparent active:scale-100"
              >
                <span
                  className={cn(
                    'truncate text-xs leading-tight',
                    isSelected ? 'font-semibold text-foreground' : 'font-medium text-foreground/90',
                    hidden && 'text-muted-foreground line-through decoration-muted-foreground/50',
                  )}
                >
                  {displayName}
                </span>
              </Button>
            )}
          </div>

          {/* Right side: hidden / locked state (click to undo) and the 3-dot menu (⋮) */}
          <div className="flex items-center shrink-0">
            {hidden && (
              <SimpleTooltip content={t('designer.layers.showWidget')}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t('designer.layers.showWidgetNamed', { name: displayName })}
                  onClick={(e) => {
                    e.stopPropagation()
                    actions.updateWidget(widget.id, { visible: true })
                  }}
                  className="h-6 w-6 text-muted-foreground hover:text-foreground"
                >
                  <EyeOff size={13} />
                </Button>
              </SimpleTooltip>
            )}
            {locked && (
              <SimpleTooltip content={t('designer.layers.unlockWidget')}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t('designer.layers.unlockWidgetNamed', { name: displayName })}
                  onClick={(e) => {
                    e.stopPropagation()
                    actions.updateWidget(widget.id, { locked: false })
                  }}
                  className="h-6 w-6 text-muted-foreground hover:text-foreground"
                >
                  <Lock size={12} />
                </Button>
              </SimpleTooltip>
            )}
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
                    'h-6 w-6 text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100',
                    (menuFor === widget.id || isSelected) && 'opacity-100',
                    menuFor === widget.id && 'bg-accent text-foreground',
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
      className="group relative flex h-8 w-full cursor-pointer items-center justify-between gap-1 rounded-md pl-1 pr-2 text-left text-foreground transition-colors hover:bg-accent"
      onClick={actions.clearSelection}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <SimpleTooltip
          content={isScreenRootCollapsed ? t('designer.layers.expandScreen') : t('designer.layers.collapseScreen')}
        >
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={(e) => {
              e.stopPropagation()
              toggleCollapsed(SCREEN_ROOT_ID)
            }}
            aria-expanded={!isScreenRootCollapsed}
            className="h-5 w-4 shrink-0 text-muted-foreground hover:text-foreground"
            aria-label={isScreenRootCollapsed ? t('designer.layers.expandScreen') : t('designer.layers.collapseScreen')}
          >
            {isScreenRootCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
          </Button>
        </SimpleTooltip>
        <Monitor aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.9} />
        <SimpleTooltip content={state.screen?.name || t('designer.properties.screen')}>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={(e) => {
              e.stopPropagation()
              actions.clearSelection()
            }}
            className="block h-auto min-w-0 flex-1 truncate p-0 text-left text-xs! font-semibold text-foreground hover:bg-transparent active:scale-100"
          >
            {state.screen?.name || t('designer.properties.screen')}
          </Button>
        </SimpleTooltip>
      </div>
      <span className="shrink-0 text-3xs tabular-nums text-muted-foreground">
        {t('designer.layers.widgetCount', { count: state.widgets.length })}
      </span>
    </div>
  )

  const renderRow = (row: LayerTreeRow) => {
    if (row.kind === 'screen') return renderScreenRow()
    if (row.kind === 'widget') return renderWidgetRow(row)
    return (
      <div className="relative h-full select-none">
        <TreeGuides depth={row.depth} guides={row.guides} isLast />
        <div
          className="flex h-8 items-center pl-6 text-2xs italic text-muted-foreground"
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
            startIcon={<Search size={14} className="text-muted-foreground" />}
            className="h-8 pl-8 pr-8 text-xs"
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
            <span className="truncate text-2xs font-medium text-muted-foreground">{t('designer.layers.order')}</span>
            <div className="flex shrink-0 items-center gap-0.5">
              {(
                [
                  { order: 'front', label: t('designer.canvas.bringToFront'), icon: BringToFront },
                  { order: 'forward', label: t('designer.tools.bringForward'), icon: ArrowUp },
                  { order: 'backward', label: t('designer.tools.sendBackward'), icon: ArrowDown },
                  { order: 'back', label: t('designer.canvas.sendToBack'), icon: SendToBack },
                ] as const
              ).map(({ order, label, icon: Icon }) => (
                <SimpleTooltip key={order} content={label}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={label}
                    disabled={!orderAvailable[order]}
                    onClick={() => arrangeSelected(order)}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <Icon size={14} />
                  </Button>
                </SimpleTooltip>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Tree Hierarchy Content */}
      <div
        ref={setListRef}
        onScroll={onScroll}
        className="mt-1.5 min-h-0 flex-1 overflow-y-auto px-1.5 pb-8 sm:pb-10 font-sans [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))]"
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
          <div className="py-6 pr-2 text-center text-xs text-muted-foreground">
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
      className="h-6 min-w-0 flex-1 rounded-md border border-primary bg-field px-1.5 text-2xs font-semibold text-foreground outline-none"
    />
  )
}
