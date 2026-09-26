import { ChevronDown, ChevronRight, Eye, EyeOff, Lock, Search, Unlock } from 'lucide-react'
import { useMemo, useState, type DragEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { DesignerWidget } from '../designer.types'
import { useDesignerStore } from '../stores/designer.store'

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

function isDescendantOf(checkId: string, ancestorId: string, widgets: DesignerWidget[]): boolean {
  let current = widgets.find((w) => w.id === checkId)
  while (current?.parentWidgetId) {
    if (current.parentWidgetId === ancestorId) return true
    current = widgets.find((w) => w.id === current?.parentWidgetId)
  }
  return false
}

export default function DesignerLayersPanel() {
  const { t } = useTranslation()
  const { state, actions } = useDesignerStore()
  const [search, setSearch] = useState('')
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<{ id: string; edge: DropEdge } | null>(null)

  const roots = useMemo(() => sortLayers(state.widgets.filter((widget) => !widget.parentWidgetId)), [state.widgets])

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
    const dragged = state.widgets.find((widget) => widget.id === draggedId)
    const target = state.widgets.find((widget) => widget.id === targetId)
    if (!dragged || !target) return

    // Prevent cycle if dragging a container into its own descendant
    if (isDescendantOf(targetId, draggedId, state.widgets)) return

    if (edge === 'inside') {
      // Reparent into target container
      const updatedWidgets = state.widgets.map((w) =>
        w.id === dragged.id ? { ...w, parentWidgetId: target.id, zIndex: 0 } : w,
      )
      actions.replaceWidgets(updatedWidgets)
      // Auto expand the target container so the dropped child is visible
      setCollapsed((prev) => {
        const next = new Set(prev)
        next.delete(target.id)
        return next
      })
      return
    }

    // Edge is 'before' or 'after'
    const newParentId = target.parentWidgetId ?? null
    const siblings = sortLayers(
      state.widgets.filter((w) => (w.parentWidgetId ?? null) === newParentId && w.id !== dragged.id),
    )
    const targetIndex = siblings.findIndex((w) => w.id === target.id)
    const insertIndex = targetIndex + (edge === 'after' ? 1 : 0)
    siblings.splice(insertIndex, 0, { ...dragged, parentWidgetId: newParentId })

    const highestZIndex = Math.max(...siblings.map((w) => w.zIndex), siblings.length - 1)
    const zIndexMap = new Map(siblings.map((w, index) => [w.id, highestZIndex - index]))

    actions.replaceWidgets(
      state.widgets.map((w) => {
        if (w.id === dragged.id) {
          return { ...w, parentWidgetId: newParentId, zIndex: zIndexMap.get(w.id) ?? w.zIndex }
        }
        if (zIndexMap.has(w.id)) {
          return { ...w, zIndex: zIndexMap.get(w.id) as number }
        }
        return w
      }),
    )
  }

  const endDrag = () => {
    setDraggedId(null)
    setDropTarget(null)
  }

  // Filter roots and their children based on search query
  const filteredRoots = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return roots

    const matchesQuery = (widget: DesignerWidget): boolean => {
      const matchName = (widget.name || widget.type).toLowerCase().includes(q)
      const children = state.widgets.filter((w) => w.parentWidgetId === widget.id)
      return matchName || children.some(matchesQuery)
    }

    return roots.filter(matchesQuery)
  }, [roots, search, state.widgets])

  const renderWidgetNode = (widget: DesignerWidget, depth = 0) => {
    const children = sortLayers(state.widgets.filter((item) => item.parentWidgetId === widget.id))
    const isContainer = isContainerWidget(widget)
    const hasChildren = children.length > 0
    const isCollapsed = search ? false : collapsed.has(widget.id)
    const isSelected = state.selectedIds.includes(widget.id)
    const isDragging = draggedId === widget.id
    const isRoot = depth === 0

    const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
      if (!draggedId || draggedId === widget.id) return
      if (isDescendantOf(widget.id, draggedId, state.widgets)) return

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
      <div key={widget.id} className="select-none">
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
          {/* Connector line for Level >= 1 */}
          {!isRoot && (
            <span className="absolute -left-[17px] top-1/2 -translate-y-1/2 flex items-center pointer-events-none">
              <span className="h-px w-2.5 bg-slate-300 dark:bg-slate-700" />
              <span className="h-2 w-2 rounded-full border border-white shadow-2xs bg-blue-500 ring-1 ring-blue-400/40 dark:border-[#080e1a]" />
            </span>
          )}

          {/* Left: Chevron toggle for containers or widgets with children */}
          {hasChildren || isContainer ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                toggleCollapsed(widget.id)
              }}
              className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 p-0.5 shrink-0"
              title={
                isCollapsed
                  ? t('designer.layers.expandGroup', 'Mở rộng nhóm')
                  : t('designer.layers.collapseGroup', 'Thu gọn nhóm')
              }
            >
              {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
            </button>
          ) : isRoot ? (
            <span className="w-5 shrink-0" />
          ) : null}

          {/* Item Name: Chỉ hiển thị tên, KHÔNG có icon gì hết */}
          <div
            onClick={(e) => {
              actions.select([widget.id], e.shiftKey || e.ctrlKey || e.metaKey)
            }}
            className={cn('flex items-center min-w-0 flex-1', !isRoot && !hasChildren && !isContainer && 'pl-0.5')}
          >
            <span
              className={cn(
                'truncate text-xs',
                isRoot ? 'tracking-tight font-medium' : 'font-medium text-[#0f2b5c] dark:text-sky-200',
              )}
            >
              {widget.name || t(`designer.palette.items.${widget.type}`, widget.type)}
            </span>
          </div>

          {/* Right side: Lock và Eye icons (giữ như hiện tại, KHÔNG phải chevron) */}
          <div className="flex items-center gap-0.5 shrink-0 opacity-80 group-hover:opacity-100">
            <button
              type="button"
              aria-label={
                widget.visible === false ? `Hiện ${widget.name || widget.type}` : `Ẩn ${widget.name || widget.type}`
              }
              title={
                widget.visible === false
                  ? t('designer.layers.showWidget', 'Hiện widget')
                  : t('designer.layers.hideWidget', 'Ẩn widget')
              }
              onClick={(e) => {
                e.stopPropagation()
                actions.updateWidget(widget.id, { visible: widget.visible === false })
              }}
              className={cn(
                'p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors',
                widget.visible === false && 'text-slate-400/60',
              )}
            >
              {widget.visible === false ? <EyeOff size={13} /> : <Eye size={13} />}
            </button>
            <button
              type="button"
              aria-label={
                widget.locked ? `Mở khóa ${widget.name || widget.type}` : `Khóa ${widget.name || widget.type}`
              }
              title={
                widget.locked
                  ? t('designer.layers.unlockWidget', 'Mở khóa widget')
                  : t('designer.layers.lockWidget', 'Khóa widget')
              }
              onClick={(e) => {
                e.stopPropagation()
                actions.updateWidget(widget.id, { locked: !widget.locked })
              }}
              className={cn(
                'p-1 rounded transition-colors',
                widget.locked
                  ? 'text-amber-500 hover:text-amber-600 dark:text-amber-400'
                  : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200',
              )}
            >
              {widget.locked ? <Lock size={13} /> : <Unlock size={13} />}
            </button>
          </div>
        </div>

        {/* Children Branch with Tree Line */}
        {!isCollapsed && (hasChildren || isContainer) && (
          <div className="relative mt-1 ml-3.5 pl-4 border-l-2 border-slate-200/90 dark:border-slate-800 space-y-1">
            {children.length === 0 ? (
              <div className="relative flex items-center py-1 select-none">
                <span className="absolute -left-[17px] top-1/2 -translate-y-1/2 flex items-center pointer-events-none">
                  <span className="h-px w-2.5 bg-slate-300 dark:bg-slate-700" />
                  <span className="h-1.5 w-1.5 rounded-full border border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800" />
                </span>
                <span className="text-[11px] italic text-slate-400 dark:text-slate-500 pl-0.5">
                  {t('designer.layers.noChildWidgets', 'Chưa có tiện ích con (kéo thả vào đây)')}
                </span>
              </div>
            ) : (
              children.map((child) => renderWidgetNode(child, depth + 1))
            )}
          </div>
        )}
      </div>
    )
  }

  const isScreenRootCollapsed = search ? false : collapsed.has(SCREEN_ROOT_ID)

  return (
    <div className="flex h-full flex-col bg-white dark:bg-[#080e1a]">
      {/* Search Input */}
      <div className="shrink-0 border-b border-slate-200/80 p-2.5 dark:border-slate-800/80">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('designer.layers.searchPlaceholder', 'Tìm kiếm lớp...')}
            className="h-8 border-slate-200/90 bg-white pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:border-blue-500 focus-visible:ring-1 focus-visible:ring-blue-500 dark:border-slate-800 dark:bg-[#0c1629] dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label={t('designer.sidebar.clearSearch', 'Xoá tìm kiếm')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Tree Hierarchy Content */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-8 sm:pb-10 font-sans [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))]">
        <div className="space-y-1.5">
          <div className="select-none">
            <div className="flex w-full items-center gap-1.5 rounded-md bg-slate-100/80 px-2 py-2 text-slate-900 dark:bg-[#10203a] dark:text-slate-100">
              <button
                type="button"
                onClick={() => toggleCollapsed(SCREEN_ROOT_ID)}
                className="shrink-0 rounded-sm p-0.5 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                aria-label={
                  isScreenRootCollapsed
                    ? t('designer.layers.expandScreen', 'Mở rộng màn hình')
                    : t('designer.layers.collapseScreen', 'Thu gọn màn hình')
                }
                title={
                  isScreenRootCollapsed
                    ? t('designer.layers.expandScreen', 'Mở rộng màn hình')
                    : t('designer.layers.collapseScreen', 'Thu gọn màn hình')
                }
              >
                {isScreenRootCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
              </button>
              <button
                type="button"
                onClick={actions.clearSelection}
                className="min-w-0 flex-1 truncate text-left text-xs font-semibold tracking-tight"
                title={state.screen?.name || t('designer.properties.screen', 'Màn hình')}
              >
                {state.screen?.name || t('designer.properties.screen', 'Màn hình')}
              </button>
              <span
                className="min-w-6 shrink-0 rounded-full bg-white/90 px-1.5 py-0.5 text-center text-[10px] font-semibold tabular-nums text-slate-600 shadow-xs dark:bg-slate-800 dark:text-slate-300"
                title={`${state.widgets.length} widget`}
              >
                {state.widgets.length}
              </span>
            </div>

            {!isScreenRootCollapsed && (
              <div className="relative mt-1.5 ml-3.5 space-y-1 border-l-2 border-slate-200/90 pl-4 dark:border-slate-800">
                {filteredRoots.length === 0 ? (
                  <div className="py-6 pr-2 text-center text-xs text-slate-400">
                    {search
                      ? t('designer.layers.noMatchForQuery', 'Không tìm thấy lớp phù hợp với "{{search}}"', { search })
                      : t('designer.layers.noWidgetsOnScreen', 'Chưa có widget nào trên màn hình')}
                  </div>
                ) : (
                  filteredRoots.map((widget) => renderWidgetNode(widget, 1))
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function sortLayers(widgets: DesignerWidget[]): DesignerWidget[] {
  return [...widgets].sort((a, b) => b.zIndex - a.zIndex)
}
