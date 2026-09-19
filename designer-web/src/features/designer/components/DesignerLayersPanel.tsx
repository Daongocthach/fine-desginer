import {
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FolderKanban,
  FolderPlus,
  GripVertical,
  Layers3,
  Lock,
  Monitor,
  Unlock,
} from 'lucide-react'
import { useMemo, useState, type DragEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { createWidgetId, type DesignerWidget } from '../designer.types'
import { useDesignerStore } from '../stores/designer.store'

type DropEdge = 'before' | 'after'

export default function DesignerLayersPanel({ projectName = 'Project' }: { projectName?: string }) {
  const { state, actions } = useDesignerStore()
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

  const createLayer = () => {
    const selected = state.widgets.filter((widget) => state.selectedIds.includes(widget.id) && !widget.parentWidgetId)
    if (selected.length === 0 || !state.screen) return
    const padding = 16
    const left = Math.max(0, Math.min(...selected.map((widget) => widget.x)) - padding)
    const top = Math.max(0, Math.min(...selected.map((widget) => widget.y)) - padding)
    const right = Math.min(state.screen.width, Math.max(...selected.map((widget) => widget.x + widget.width)) + padding)
    const bottom = Math.min(
      state.screen.height,
      Math.max(...selected.map((widget) => widget.y + widget.height)) + padding,
    )
    const id = createWidgetId()
    const layer: DesignerWidget = {
      id,
      screenId: state.screen.id,
      type: 'GROUP',
      name: `Layer ${state.widgets.filter((item) => item.type.toUpperCase() === 'GROUP').length + 1}`,
      parentWidgetId: null,
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
      rotation: 0,
      zIndex: Math.min(...selected.map((widget) => widget.zIndex), 0),
      visible: true,
      locked: false,
      config: { fill: 'transparent', stroke: '#3b82f6', radius: 4, layer: true },
      bindings: [],
      actions: [],
    }
    actions.replaceWidgets([
      ...state.widgets.map((widget) =>
        selected.some((item) => item.id === widget.id) ? { ...widget, parentWidgetId: id } : widget,
      ),
      layer,
    ])
    actions.select([id])
  }

  const reorderLayer = (targetId: string, edge: DropEdge) => {
    if (!draggedId || draggedId === targetId) return
    const dragged = state.widgets.find((widget) => widget.id === draggedId)
    const target = state.widgets.find((widget) => widget.id === targetId)
    if (!dragged || !target || dragged.parentWidgetId !== target.parentWidgetId) return

    const siblings = sortLayers(
      state.widgets.filter((widget) => (widget.parentWidgetId ?? null) === (target.parentWidgetId ?? null)),
    )
    const reordered = siblings.filter((widget) => widget.id !== dragged.id)
    const targetIndex = reordered.findIndex((widget) => widget.id === target.id)
    reordered.splice(targetIndex + (edge === 'after' ? 1 : 0), 0, dragged)
    const highestZIndex = Math.max(...siblings.map((widget) => widget.zIndex), siblings.length - 1)
    const zIndexById = new Map(reordered.map((widget, index) => [widget.id, highestZIndex - index]))

    actions.replaceWidgets(
      state.widgets.map((widget) =>
        zIndexById.has(widget.id) ? { ...widget, zIndex: zIndexById.get(widget.id) as number } : widget,
      ),
    )
  }

  const endDrag = () => {
    setDraggedId(null)
    setDropTarget(null)
  }

  return (
    <div className="flex h-full flex-col bg-white dark:bg-[#080e1a]">
      <div className="flex items-center justify-between border-b p-3 dark:border-slate-800">
        <div>
          <strong className="text-sm">Layers</strong>
          <p className="text-[10px] text-slate-400">Project → Screen → Components</p>
        </div>
        <Button
          size="icon"
          variant="outline"
          className="h-8 w-8"
          onClick={createLayer}
          disabled={state.selectedIds.length === 0}
          title="Tạo layer từ vùng chọn"
        >
          <FolderPlus size={14} />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        <TreeNode
          icon={<FolderKanban size={14} className="text-amber-500" />}
          label={projectName}
          collapsed={collapsed.has('project')}
          onToggle={() => toggleCollapsed('project')}
        />
        {!collapsed.has('project') && state.screen && (
          <>
            <TreeNode
              icon={<Monitor size={13} className="text-blue-500" />}
              label={state.screen.name || 'Main'}
              depth={1}
              collapsed={collapsed.has('screen')}
              onToggle={() => toggleCollapsed('screen')}
              onSelect={actions.clearSelection}
            />
            {!collapsed.has('screen') &&
              roots.map((widget) => (
                <LayerRow
                  key={widget.id}
                  widget={widget}
                  depth={2}
                  widgets={state.widgets}
                  collapsed={collapsed}
                  onToggle={toggleCollapsed}
                  draggedId={draggedId}
                  dropTarget={dropTarget}
                  onDragStart={setDraggedId}
                  onDragOver={setDropTarget}
                  onDrop={reorderLayer}
                  onDragEnd={endDrag}
                />
              ))}
          </>
        )}
      </div>
      <p className="border-t p-3 text-[10px] leading-relaxed text-slate-400 dark:border-slate-800">
        Kéo component lên hoặc xuống để đổi thứ tự hiển thị trên Design. Component chỉ có thể sắp xếp trong cùng một
        cấp.
      </p>
    </div>
  )
}

function TreeNode({
  icon,
  label,
  depth = 0,
  collapsed,
  onToggle,
  onSelect,
}: {
  icon: ReactNode
  label: string
  depth?: number
  collapsed: boolean
  onToggle: () => void
  onSelect?: () => void
}) {
  return (
    <div
      className="flex h-8 items-center gap-1 rounded px-1 hover:bg-slate-100 dark:hover:bg-slate-800"
      style={{ paddingLeft: 4 + depth * 14 }}
    >
      <button
        type="button"
        onClick={onToggle}
        className="grid h-6 w-4 place-items-center text-slate-400"
        aria-label={collapsed ? `Mở ${label}` : `Đóng ${label}`}
      >
        {collapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
      </button>
      <button
        type="button"
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-center gap-1.5 text-left font-medium"
      >
        {icon}
        <span className="truncate">{label}</span>
      </button>
    </div>
  )
}

function LayerRow({
  widget,
  depth,
  widgets,
  collapsed,
  onToggle,
  draggedId,
  dropTarget,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: {
  widget: DesignerWidget
  depth: number
  widgets: DesignerWidget[]
  collapsed: Set<string>
  onToggle: (id: string) => void
  draggedId: string | null
  dropTarget: { id: string; edge: DropEdge } | null
  onDragStart: (id: string) => void
  onDragOver: (target: { id: string; edge: DropEdge }) => void
  onDrop: (id: string, edge: DropEdge) => void
  onDragEnd: () => void
}) {
  const { state, actions } = useDesignerStore()
  const children = sortLayers(widgets.filter((item) => item.parentWidgetId === widget.id))
  const isCollapsed = collapsed.has(widget.id)
  const selected = state.selectedIds.includes(widget.id)
  const isDragging = draggedId === widget.id
  const canDrop = draggedId
    ? widgets.find((item) => item.id === draggedId)?.parentWidgetId === widget.parentWidgetId
    : false

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!canDrop || draggedId === widget.id) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    const rect = event.currentTarget.getBoundingClientRect()
    onDragOver({ id: widget.id, edge: event.clientY < rect.top + rect.height / 2 ? 'before' : 'after' })
  }

  return (
    <>
      <div
        draggable
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', widget.id)
          onDragStart(widget.id)
        }}
        onDragOver={handleDragOver}
        onDrop={(event) => {
          event.preventDefault()
          if (dropTarget?.id === widget.id) onDrop(widget.id, dropTarget.edge)
          onDragEnd()
        }}
        onDragEnd={onDragEnd}
        className={cn(
          'group relative flex h-8 items-center gap-1 rounded px-1',
          selected
            ? 'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
            : 'hover:bg-slate-100 dark:hover:bg-slate-800',
          isDragging && 'opacity-40',
          dropTarget?.id === widget.id &&
            dropTarget.edge === 'before' &&
            'before:absolute before:inset-x-1 before:top-0 before:h-0.5 before:bg-blue-500',
          dropTarget?.id === widget.id &&
            dropTarget.edge === 'after' &&
            'after:absolute after:inset-x-1 after:bottom-0 after:h-0.5 after:bg-blue-500',
        )}
        style={{ paddingLeft: 4 + depth * 14 }}
      >
        <GripVertical size={12} className="shrink-0 cursor-grab text-slate-300 group-hover:text-slate-500" />
        <button
          type="button"
          onClick={() => onToggle(widget.id)}
          className="grid h-6 w-4 place-items-center text-slate-400"
          aria-label={isCollapsed ? `Mở ${widget.name}` : `Đóng ${widget.name}`}
        >
          {children.length ? isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} /> : null}
        </button>
        <button
          type="button"
          onClick={() => actions.select([widget.id])}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
        >
          <Layers3 size={13} />
          <span className="truncate">{widget.name || widget.type}</span>
        </button>
        <button
          type="button"
          aria-label={widget.visible === false ? `Hiện ${widget.name}` : `Ẩn ${widget.name}`}
          onClick={() => actions.updateWidget(widget.id, { visible: widget.visible === false })}
          className="p-1 text-slate-400"
        >
          {widget.visible === false ? <EyeOff size={12} /> : <Eye size={12} />}
        </button>
        <button
          type="button"
          aria-label={widget.locked ? `Mở khóa ${widget.name}` : `Khóa ${widget.name}`}
          onClick={() => actions.updateWidget(widget.id, { locked: !widget.locked })}
          className="p-1 text-slate-400"
        >
          {widget.locked ? <Lock size={12} /> : <Unlock size={12} />}
        </button>
      </div>
      {!isCollapsed &&
        children.map((child) => (
          <LayerRow
            key={child.id}
            widget={child}
            depth={depth + 1}
            widgets={widgets}
            collapsed={collapsed}
            onToggle={onToggle}
            draggedId={draggedId}
            dropTarget={dropTarget}
            onDragStart={onDragStart}
            onDragOver={onDragOver}
            onDrop={onDrop}
            onDragEnd={onDragEnd}
          />
        ))}
    </>
  )
}

function sortLayers(widgets: DesignerWidget[]): DesignerWidget[] {
  return [...widgets].sort((a, b) => b.zIndex - a.zIndex)
}
