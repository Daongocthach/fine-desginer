import {
  ArrowDown,
  ArrowUp,
  BringToFront,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  Lock,
  Search,
  SendToBack,
  ShieldCheck,
  Unlock,
  X,
} from 'lucide-react'
import { useMemo, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { isWidgetRoleRestricted } from '@/features/runtime/utils/widget-access.utils'
import { cn } from '@/utils/cn'
import { useShallow } from 'zustand/react/shallow'
import { useDesignerActions, useDesignerStore } from '../stores/designer.store'
import { layerPlacementPatches, siblingLayerOrderPatches, type LayerOrder } from '../utils/widget-arrange.utils'
import type { DesignerWidget } from '@/features/widgets/types'

type DropEdge = 'before' | 'after' | 'inside'

const SCREEN_ROOT_ID = '__screen-root__'

function isContainerWidget(widget: DesignerWidget): boolean {
  const type = (widget.type || '').toUpperCase()
  return (
    type === 'GROUP' ||
    type === 'FRAME' ||
    type === 'PANEL' ||
    type === 'CONTAINER' ||
    type === 'POPUP' ||
    Boolean(widget.config?.layer)
  )
}

function isDescendantOf(
  checkId: string,
  ancestorId: string,
  widgetsById: ReadonlyMap<string, DesignerWidget>,
): boolean {
  let current = widgetsById.get(checkId)
  const visited = new Set<string>()
  while (current?.parentWidgetId && !visited.has(current.id)) {
    if (current.parentWidgetId === ancestorId) return true
    visited.add(current.id)
    current = widgetsById.get(current.parentWidgetId)
  }
  return false
}

const NO_CHILDREN: DesignerWidget[] = []

interface LayerIndex {
  widgetsById: Map<string, DesignerWidget>
  /** Children of each widget, front-most first. */
  childrenByParentId: Map<string, DesignerWidget[]>
  roots: DesignerWidget[]
}

/** Parent/child lookups built once per widget list instead of filtering all widgets for every tree node. */
function buildLayerIndex(widgets: readonly DesignerWidget[]): LayerIndex {
  const widgetsById = new Map(widgets.map((widget) => [widget.id, widget]))
  const childrenByParentId = new Map<string, DesignerWidget[]>()
  const roots: DesignerWidget[] = []
  for (const widget of widgets) {
    if (!widget.parentWidgetId) {
      roots.push(widget)
      continue
    }
    const siblings = childrenByParentId.get(widget.parentWidgetId)
    if (siblings) siblings.push(widget)
    else childrenByParentId.set(widget.parentWidgetId, [widget])
  }
  for (const [parentId, children] of childrenByParentId) childrenByParentId.set(parentId, sortLayers(children))
  return { widgetsById, childrenByParentId, roots: sortLayers(roots) }
}

export function DesignerLayersPanel() {
  const { t } = useTranslation()
  const state = useDesignerStore(
    useShallow((s) => ({ screen: s.screen, selectedIds: s.selectedIds, widgets: s.widgets })),
  )
  const actions = useDesignerActions()
  const [search, setSearch] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<{ id: string; edge: DropEdge } | null>(null)

  const { widgetsById, childrenByParentId, roots } = useMemo(() => buildLayerIndex(state.widgets), [state.widgets])
  const selectedIdSet = useMemo(() => new Set(state.selectedIds), [state.selectedIds])
  const childrenOf = (id: string) => childrenByParentId.get(id) ?? NO_CHILDREN
  const singleSelected = state.selectedIds.length === 1 ? widgetsById.get(state.selectedIds[0]) : undefined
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

  // Filter roots and their children based on search query
  const filteredRoots = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return roots

    // A widget matches when its name or any descendant matches; each widget is checked once.
    const matches = new Map<string, boolean>()
    const matchesQuery = (widget: DesignerWidget): boolean => {
      const known = matches.get(widget.id)
      if (known !== undefined) return known
      matches.set(widget.id, false) // Guards against parent cycles in malformed documents.
      const result =
        (widget.name || widget.type).toLowerCase().includes(q) ||
        (childrenByParentId.get(widget.id) ?? NO_CHILDREN).some(matchesQuery)
      matches.set(widget.id, result)
      return result
    }

    return roots.filter(matchesQuery)
  }, [childrenByParentId, roots, search])

  const renderWidgetNode = (
    widget: DesignerWidget,
    depth = 0,
    ancestors: ReadonlySet<string> = new Set(),
    isLast = false,
    isFirst = false,
  ) => {
    // Malformed documents may contain parent cycles; never render a widget inside itself.
    if (ancestors.has(widget.id)) return null
    const children = childrenOf(widget.id)
    const isContainer = isContainerWidget(widget)
    const hasChildren = children.length > 0
    const isCollapsed = search ? false : collapsed.has(widget.id)
    const isSelected = selectedIdSet.has(widget.id)
    const isDragging = draggedId === widget.id
    const isRoot = depth === 0
    const displayName = widget.name || t(`designer.palette.items.${widget.type}`, widget.type)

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
      <div key={widget.id} className="relative select-none">
        {/* Continuous vertical line connecting non-last item to the next sibling */}
        {!isRoot && !isLast && (
          <span
            aria-hidden="true"
            className={cn(
              'absolute -left-[17px] -bottom-1 w-0.5 bg-slate-200/90 dark:bg-slate-800 pointer-events-none',
              isFirst ? '-top-1.5' : '-top-1',
            )}
          />
        )}

        {/* Widget Row */}
        <div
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
          className={cn(
            'group relative flex w-full items-center justify-between gap-1.5 rounded-lg py-1.5 px-2 text-left transition-colors cursor-pointer',
            isRoot
              ? isSelected
                ? 'bg-blue-50/90 text-blue-950 dark:bg-[#102347] dark:text-blue-100 font-semibold shadow-2xs'
                : 'text-slate-800 hover:bg-slate-100/70 dark:text-slate-200 dark:hover:bg-slate-850/50'
              : isSelected
                ? 'bg-blue-50/70 text-blue-950 dark:bg-[#102347]/60 dark:text-blue-100 font-medium'
                : 'text-slate-700 hover:bg-slate-100/60 dark:text-slate-300 dark:hover:bg-slate-850/50',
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
          {/* Vertical line for the last item: stops right at the row center (bottom-1/2) */}
          {!isRoot && isLast && (
            <span
              aria-hidden="true"
              className={cn(
                'absolute -left-[17px] bottom-1/2 w-0.5 bg-slate-200/90 dark:bg-slate-800 pointer-events-none',
                isFirst ? '-top-1.5' : '-top-1',
              )}
            />
          )}

          {/* Connector line for Level >= 1 */}
          {!isRoot && (
            <span className="absolute -left-[17px] top-1/2 -translate-y-1/2 flex items-center pointer-events-none">
              <span className="h-px w-2.5 bg-slate-300 dark:bg-slate-700" />
              <span className="h-2 w-2 rounded-full border border-white shadow-2xs bg-blue-500 ring-1 ring-blue-400/40 dark:border-[#080e1a]" />
            </span>
          )}

          {/* Left: Chevron toggle for containers or widgets with children */}
          {hasChildren || isContainer ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={(e) => {
                e.stopPropagation()
                toggleCollapsed(widget.id)
              }}
              className="h-5 w-5 shrink-0 rounded-md text-muted-foreground hover:text-foreground"
              title={isCollapsed ? t('designer.layers.expandGroup') : t('designer.layers.collapseGroup')}
              aria-label={isCollapsed ? t('designer.layers.expandGroup') : t('designer.layers.collapseGroup')}
              aria-expanded={!isCollapsed}
            >
              {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
            </Button>
          ) : isRoot ? (
            <span className="w-5 shrink-0" />
          ) : null}

          {/* Item Name: Chỉ hiển thị tên, KHÔNG có icon gì hết */}
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={(e) => {
              actions.select([widget.id], e.shiftKey || e.ctrlKey || e.metaKey)
            }}
            aria-pressed={isSelected}
            className={cn(
              'h-auto min-w-0 flex-1 justify-start rounded-md p-0 text-left font-normal hover:bg-transparent active:scale-100',
              !isRoot && !hasChildren && !isContainer && 'pl-0.5',
            )}
          >
            <span
              className={cn(
                'truncate text-xs',
                isRoot ? 'tracking-tight font-medium' : 'font-medium text-[#0f2b5c] dark:text-sky-200',
              )}
            >
              {displayName}
            </span>
          </Button>

          {/* Right side: Lock và Eye icons (giữ như hiện tại, KHÔNG phải chevron) */}
          <div className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100">
            {isWidgetRoleRestricted(widget.config) && (
              <span
                className="flex h-6 w-6 items-center justify-center text-blue-600 dark:text-blue-400"
                role="img"
                aria-label={t('runtime.widgetAccess.layerRestricted', { name: displayName })}
                title={t('runtime.widgetAccess.layerRestrictedShort')}
              >
                <ShieldCheck size={13} />
              </span>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={
                widget.visible === false
                  ? t('designer.layers.showWidgetNamed', { name: displayName })
                  : t('designer.layers.hideWidgetNamed', { name: displayName })
              }
              title={widget.visible === false ? t('designer.layers.showWidget') : t('designer.layers.hideWidget')}
              onClick={(e) => {
                e.stopPropagation()
                actions.updateWidget(widget.id, { visible: widget.visible === false })
              }}
              className={cn(
                'h-6 w-6 rounded-md text-muted-foreground hover:text-foreground',
                widget.visible === false && 'text-muted-foreground/60',
              )}
            >
              {widget.visible === false ? <EyeOff size={13} /> : <Eye size={13} />}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={
                widget.locked
                  ? t('designer.layers.unlockWidgetNamed', { name: displayName })
                  : t('designer.layers.lockWidgetNamed', { name: displayName })
              }
              title={widget.locked ? t('designer.layers.unlockWidget') : t('designer.layers.lockWidget')}
              onClick={(e) => {
                e.stopPropagation()
                actions.updateWidget(widget.id, { locked: !widget.locked })
              }}
              className={cn(
                'h-6 w-6 rounded-md',
                widget.locked
                  ? 'text-amber-500 hover:text-amber-600 dark:text-amber-400'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {widget.locked ? <Lock size={13} /> : <Unlock size={13} />}
            </Button>
          </div>
        </div>

        {/* Children Branch with Tree Line */}
        {!isCollapsed && (hasChildren || isContainer) && (
          <div className="relative mt-1 ml-3.5 pl-4 space-y-1">
            {children.length === 0 ? (
              <div className="relative flex items-center py-1 select-none">
                <span
                  aria-hidden="true"
                  className="absolute -left-[17px] -top-1 bottom-1/2 w-0.5 bg-slate-200/90 dark:bg-slate-800 pointer-events-none"
                />
                <span className="absolute -left-[17px] top-1/2 -translate-y-1/2 flex items-center pointer-events-none">
                  <span className="h-px w-2.5 bg-slate-300 dark:bg-slate-700" />
                  <span className="h-1.5 w-1.5 rounded-full border border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800" />
                </span>
                <span className="text-[11px] italic text-slate-400 dark:text-slate-500 pl-0.5">
                  {t('designer.layers.noChildWidgets')}
                </span>
              </div>
            ) : (
              children.map((child, index) =>
                renderWidgetNode(
                  child,
                  depth + 1,
                  new Set([...ancestors, widget.id]),
                  index === children.length - 1,
                  index === 0,
                ),
              )
            )}
          </div>
        )}
      </div>
    )
  }

  const isScreenRootCollapsed = search ? false : collapsed.has(SCREEN_ROOT_ID)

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
            startIcon={<Search size={13} />}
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
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-8 sm:pb-10 font-sans [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))]">
        <div className="space-y-1.5">
          <div className="select-none">
            <div className="flex w-full items-center gap-1.5 rounded-md bg-slate-100/80 px-2 py-2 text-slate-900 dark:bg-[#10203a] dark:text-slate-100">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={() => toggleCollapsed(SCREEN_ROOT_ID)}
                aria-expanded={!isScreenRootCollapsed}
                className="h-5 w-5 shrink-0 rounded-md text-muted-foreground hover:text-foreground"
                aria-label={
                  isScreenRootCollapsed ? t('designer.layers.expandScreen') : t('designer.layers.collapseScreen')
                }
                title={isScreenRootCollapsed ? t('designer.layers.expandScreen') : t('designer.layers.collapseScreen')}
              >
                {isScreenRootCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={actions.clearSelection}
                className="block h-auto min-w-0 flex-1 truncate rounded-md p-0 text-left text-xs font-semibold tracking-tight hover:bg-transparent active:scale-100"
                title={state.screen?.name || t('designer.properties.screen')}
              >
                {state.screen?.name || t('designer.properties.screen')}
              </Button>
              <span
                className="min-w-6 shrink-0 rounded-full bg-white/90 px-1.5 py-0.5 text-center text-[10px] font-semibold tabular-nums text-slate-600 shadow-xs dark:bg-slate-800 dark:text-slate-300"
                title={t('designer.layers.widgetCount', { count: state.widgets.length })}
              >
                {state.widgets.length}
              </span>
            </div>

            {!isScreenRootCollapsed && (
              <div className="relative mt-1.5 ml-3.5 space-y-1 pl-4">
                {filteredRoots.length === 0 ? (
                  <div className="py-6 pr-2 text-center text-xs text-slate-400">
                    {search ? t('designer.layers.noMatchForQuery', { search }) : t('designer.layers.noWidgetsOnScreen')}
                  </div>
                ) : (
                  filteredRoots.map((widget, index) =>
                    renderWidgetNode(widget, 1, new Set(), index === filteredRoots.length - 1, index === 0),
                  )
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function sortLayers(widgets: readonly DesignerWidget[]): DesignerWidget[] {
  return [...widgets].sort((a, b) => b.zIndex - a.zIndex)
}
