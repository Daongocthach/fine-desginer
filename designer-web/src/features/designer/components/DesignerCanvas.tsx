import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react'
import { BringToFront, Copy, Eye, EyeOff, Grid3X3, Lock, Minus, Plus, SendToBack, Trash2, Unlock } from 'lucide-react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/ui/button'
import WidgetRenderer from '@/features/widgets/common/WidgetRenderer'
import type { TagValueSnapshot } from '../binding-values'
import { useDesignerStore } from '../stores/designer.store'
import { DESIGNER_WIDGET_MIME } from './designer-sidebar.constants'

interface DesignerCanvasProps {
  showGrid?: boolean
  gridColor?: string
  onWidgetSelect?: (widgetId: string) => void
  activeTool?: 'select' | 'pan'
  tagValues?: TagValueSnapshot
}

interface Interaction {
  id: string
  kind: 'move' | 'resize'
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
}

interface ContextMenuState {
  widgetId: string
  x: number
  y: number
}

interface PanState {
  pointerId: number
  startX: number
  startY: number
  scrollLeft: number
  scrollTop: number
}

interface ZoomAnchor {
  clientX: number
  clientY: number
  canvasX: number
  canvasY: number
}

const CANVAS_HORIZONTAL_GUTTER = 384
const CANVAS_VERTICAL_GUTTER = 192

export default function DesignerCanvas({
  showGrid = true,
  gridColor = '#334155',
  onWidgetSelect,
  activeTool = 'select',
  tagValues = {},
}: DesignerCanvasProps) {
  const { state, actions } = useDesignerStore()
  const canvasRef = useRef<HTMLDivElement>(null)
  const scrollportRef = useRef<HTMLDivElement>(null)
  const interactionRef = useRef<Interaction | null>(null)
  const panRef = useRef<PanState | null>(null)
  const zoomAnchorRef = useRef<ZoomAnchor | null>(null)
  const [interaction, setInteraction] = useState<Interaction | null>(null)
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null)
  const [editingWidgetId, setEditingWidgetId] = useState<string | null>(null)
  const [spacePressed, setSpacePressed] = useState(false)
  const [isPanning, setIsPanning] = useState(false)
  const screen = state.screen
  const isPanMode = activeTool === 'pan' || spacePressed

  useLayoutEffect(() => {
    const anchor = zoomAnchorRef.current
    const scrollport = scrollportRef.current
    const canvas = canvasRef.current
    if (!anchor || !scrollport || !canvas) return

    const canvasRect = canvas.getBoundingClientRect()
    const anchoredClientX = canvasRect.left + anchor.canvasX * state.zoom
    const anchoredClientY = canvasRect.top + anchor.canvasY * state.zoom
    scrollport.scrollLeft += anchoredClientX - anchor.clientX
    scrollport.scrollTop += anchoredClientY - anchor.clientY
    zoomAnchorRef.current = null
  }, [state.zoom])

  useEffect(() => {
    const isEditable = (target: EventTarget | null) =>
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || isEditable(event.target)) return
      event.preventDefault()
      setSpacePressed(true)
    }
    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') setSpacePressed(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [])

  useEffect(() => {
    const handleDeleteShortcut = (event: KeyboardEvent) => {
      const target = event.target
      const isEditable =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      if (isEditable || editingWidgetId || activeTool !== 'select') return
      if ((event.key === 'Delete' || event.key === 'Backspace') && state.selectedIds.length > 0) {
        event.preventDefault()
        actions.removeWidgets(state.selectedIds)
      }
    }
    window.addEventListener('keydown', handleDeleteShortcut)
    return () => window.removeEventListener('keydown', handleDeleteShortcut)
  }, [actions, activeTool, editingWidgetId, state.selectedIds])

  useEffect(() => {
    const handleMove = (event: PointerEvent) => {
      const current = interactionRef.current
      if (!current) return
      const dx = (event.clientX - current.startClientX) / state.zoom
      const dy = (event.clientY - current.startClientY) / state.zoom
      const snap = (value: number) =>
        state.snapToGrid ? Math.round(value / state.gridSize) * state.gridSize : Math.round(value)
      const next =
        current.kind === 'move'
          ? { ...current, x: snap(current.startX + dx), y: snap(current.startY + dy) }
          : {
              ...current,
              width: Math.max(20, snap(current.startWidth + dx)),
              height: Math.max(20, snap(current.startHeight + dy)),
            }
      interactionRef.current = next
      setInteraction(next)
    }
    const handleUp = () => {
      const current = interactionRef.current
      if (!current) return
      actions.updateWidget(current.id, {
        x: current.x,
        y: current.y,
        width: current.width,
        height: current.height,
      })
      interactionRef.current = null
      setInteraction(null)
    }
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
    }
  }, [actions, state.gridSize, state.snapToGrid, state.zoom])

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
  ) {
    if (isPanMode) return
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    actions.select([widget.id], event.shiftKey)
    onWidgetSelect?.(widget.id)
    if (widget.locked) return
    const next: Interaction = {
      id: widget.id,
      kind,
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
    }
    interactionRef.current = next
    setInteraction(next)
  }

  function beginPan(event: ReactPointerEvent<HTMLDivElement>) {
    if (!isPanMode || event.button !== 0) return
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
    }
    setIsPanning(true)
  }

  function movePan(event: ReactPointerEvent<HTMLDivElement>) {
    const pan = panRef.current
    const scrollport = scrollportRef.current
    if (!pan || !scrollport || pan.pointerId !== event.pointerId) return
    scrollport.scrollLeft = pan.scrollLeft - (event.clientX - pan.startX)
    scrollport.scrollTop = pan.scrollTop - (event.clientY - pan.startY)
  }

  function endPan(event: ReactPointerEvent<HTMLDivElement>) {
    if (panRef.current?.pointerId !== event.pointerId) return
    panRef.current = null
    setIsPanning(false)
    scrollportRef.current?.releasePointerCapture(event.pointerId)
  }

  function handleViewportWheel(event: ReactWheelEvent<HTMLDivElement>) {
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
    const nextZoom = Math.min(4, Math.max(0.1, state.zoom * zoomFactor))
    if (nextZoom === state.zoom) {
      zoomAnchorRef.current = null
      return
    }
    actions.setZoom(nextZoom)
  }

  function openContextMenu(event: ReactMouseEvent, widgetId: string) {
    event.preventDefault()
    event.stopPropagation()
    actions.select([widgetId])
    onWidgetSelect?.(widgetId)
    setContextMenu({ widgetId, x: event.clientX, y: event.clientY })
  }

  function beginInlineEdit(event: ReactMouseEvent, widget: (typeof state.widgets)[number]) {
    const type = widget.type.toUpperCase()
    if (widget.locked || !['TEXT', 'BUTTON', 'PUSH_BUTTON', 'NAVIGATION_BUTTON', 'POPUP_BUTTON'].includes(type)) return
    event.preventDefault()
    event.stopPropagation()
    actions.select([widget.id])
    onWidgetSelect?.(widget.id)
    setEditingWidgetId(widget.id)
  }

  function runContextAction(action: 'duplicate' | 'front' | 'back' | 'lock' | 'visible' | 'delete') {
    const widget = state.widgets.find((item) => item.id === contextMenu?.widgetId)
    if (!widget) return
    const zIndexes = state.widgets.map((item) => item.zIndex)
    if (action === 'duplicate') {
      actions.addWidget({
        ...widget,
        id: undefined,
        name: `${widget.name || widget.type} copy`,
        x: widget.x + state.gridSize,
        y: widget.y + state.gridSize,
        zIndex: Math.max(0, ...zIndexes) + 1,
        parentWidgetId: null,
        config: { ...widget.config },
      })
    }
    if (action === 'front') actions.updateWidget(widget.id, { zIndex: Math.max(0, ...zIndexes) + 1 })
    if (action === 'back') actions.updateWidget(widget.id, { zIndex: Math.min(0, ...zIndexes) - 1 })
    if (action === 'lock') actions.updateWidget(widget.id, { locked: !widget.locked })
    if (action === 'visible') actions.updateWidget(widget.id, { visible: widget.visible === false })
    if (action === 'delete') actions.removeWidgets([widget.id])
    setContextMenu(null)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    const raw = event.dataTransfer.getData(DESIGNER_WIDGET_MIME) || event.dataTransfer.getData('application/json')
    if (!raw || !screen || !canvasRef.current) return
    try {
      const payload = JSON.parse(raw) as {
        type?: string
        defaultSize?: { width?: number; height?: number }
        defaultConfig?: Record<string, unknown>
      }
      if (!payload.type) return
      const rect = canvasRef.current.getBoundingClientRect()
      const width = payload.defaultSize?.width ?? 120
      const height = payload.defaultSize?.height ?? 80
      const snap = (value: number) =>
        state.snapToGrid ? Math.round(value / state.gridSize) * state.gridSize : Math.round(value)
      actions.addWidget({
        screenId: screen.id,
        type: payload.type === 'circle' ? 'ELLIPSE' : payload.type,
        name: payload.type,
        x: snap((event.clientX - rect.left) / state.zoom - width / 2),
        y: snap((event.clientY - rect.top) / state.zoom - height / 2),
        width,
        height,
        zIndex: state.widgets.length,
        config: payload.defaultConfig ?? defaultConfig(payload.type),
      })
      onWidgetSelect?.('')
    } catch {
      // Ignore unrelated drag payloads.
    }
  }

  return (
    <section className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#050912]">
      <div
        ref={scrollportRef}
        className={`flex-1 overflow-auto ${isPanMode ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'}`}
        onClick={() => !isPanMode && actions.clearSelection()}
        onPointerDown={beginPan}
        onPointerMove={movePan}
        onPointerUp={endPan}
        onPointerCancel={endPan}
        onWheel={handleViewportWheel}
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
              style={{ width: screen.width * state.zoom, height: screen.height * state.zoom }}
              className="relative shrink-0"
            >
              <div
                ref={canvasRef}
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
                  backgroundColor: screen.background || '#0B1220',
                  backgroundImage: showGrid
                    ? `linear-gradient(to right, ${gridColor}55 1px, transparent 1px), linear-gradient(to bottom, ${gridColor}55 1px, transparent 1px)`
                    : 'none',
                  backgroundSize: `${state.gridSize}px ${state.gridSize}px`,
                }}
                className="absolute left-0 top-0 overflow-hidden border border-slate-700 shadow-2xl"
              >
                {state.widgets.map((widget) => {
                  const live = interaction?.id === widget.id ? interaction : null
                  const selected = state.selectedIds.includes(widget.id)
                  return (
                    <div
                      key={widget.id}
                      onPointerDown={(event) => beginInteraction(event, widget, 'move')}
                      onContextMenu={(event) => openContextMenu(event, widget.id)}
                      onDoubleClick={(event) => beginInlineEdit(event, widget)}
                      onClick={(event) => event.stopPropagation()}
                      style={{
                        position: 'absolute',
                        left: live?.x ?? widget.x,
                        top: live?.y ?? widget.y,
                        width: live?.width ?? widget.width,
                        height: live?.height ?? widget.height,
                        transform: `rotate(${widget.rotation}deg)`,
                        zIndex: widget.zIndex,
                        cursor: isPanMode ? 'inherit' : widget.locked ? 'not-allowed' : 'move',
                        pointerEvents: isPanMode ? 'none' : 'auto',
                      }}
                      className={
                        selected
                          ? 'outline outline-2 outline-blue-500'
                          : 'hover:outline hover:outline-1 hover:outline-blue-400/70'
                      }
                    >
                      {editingWidgetId === widget.id ? (
                        <input
                          autoFocus
                          value={typeof widget.config.text === 'string' ? widget.config.text : ''}
                          onPointerDown={(event) => event.stopPropagation()}
                          onClick={(event) => event.stopPropagation()}
                          onChange={(event) => actions.updateWidgetConfig(widget.id, { text: event.target.value })}
                          onBlur={() => setEditingWidgetId(null)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === 'Escape') {
                              event.preventDefault()
                              setEditingWidgetId(null)
                            }
                          }}
                          aria-label={widget.type.toUpperCase() === 'BUTTON' ? 'Sửa nội dung nút' : 'Sửa nội dung text'}
                          className="h-full w-full border-2 border-blue-400 bg-white/95 px-2 text-center text-slate-950 outline-none"
                          style={{
                            fontSize: typeof widget.config.fontSize === 'number' ? widget.config.fontSize : undefined,
                          }}
                        />
                      ) : (
                        <WidgetRenderer widget={widget} values={tagValues} />
                      )}
                      {selected && !widget.locked && (
                        <button
                          type="button"
                          aria-label="Resize widget"
                          onPointerDown={(event) => beginInteraction(event, widget, 'resize')}
                          className="absolute -bottom-1.5 -right-1.5 h-3 w-3 rounded-sm border border-white bg-blue-500"
                          style={{ cursor: 'nwse-resize' }}
                        />
                      )}
                    </div>
                  )
                })}
                {state.widgets.length === 0 && (
                  <div className="pointer-events-none absolute inset-0 grid place-items-center text-center text-sm text-slate-500">
                    <div>
                      <Grid3X3 className="mx-auto mb-2" size={28} />
                      Kéo component từ sidebar vào đây hoặc nhập JSON rồi lưu
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-400">Đang tải màn hình…</p>
          )}
        </div>
      </div>

      <footer className="flex h-9 shrink-0 items-center justify-between border-t border-slate-800 bg-[#080e1a] px-4 text-[11px] text-slate-400">
        <span>
          {screen ? `${screen.width} × ${screen.height}` : '—'} · Grid {state.gridSize}px
        </span>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            aria-label="Zoom out"
            onClick={() => actions.setZoom(state.zoom - 0.25)}
          >
            <Minus size={13} />
          </Button>
          <span className="w-10 text-center font-mono">{Math.round(state.zoom * 100)}%</span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            aria-label="Zoom in"
            onClick={() => actions.setZoom(state.zoom + 0.25)}
          >
            <Plus size={13} />
          </Button>
        </div>
      </footer>
      {contextMenu &&
        createPortal(
          <WidgetContextMenu
            x={contextMenu.x}
            y={contextMenu.y}
            widget={state.widgets.find((item) => item.id === contextMenu.widgetId)}
            onAction={runContextAction}
          />,
          document.body,
        )}
    </section>
  )
}

function WidgetContextMenu({
  x,
  y,
  widget,
  onAction,
}: {
  x: number
  y: number
  widget?: { locked?: boolean; visible?: boolean }
  onAction: (action: 'duplicate' | 'front' | 'back' | 'lock' | 'visible' | 'delete') => void
}) {
  const items = [
    { action: 'duplicate' as const, label: 'Duplicate', shortcut: '⌘D', icon: Copy },
    { action: 'front' as const, label: 'Bring to front', icon: BringToFront },
    { action: 'back' as const, label: 'Send to back', icon: SendToBack },
    { action: 'lock' as const, label: widget?.locked ? 'Unlock' : 'Lock', icon: widget?.locked ? Unlock : Lock },
    {
      action: 'visible' as const,
      label: widget?.visible === false ? 'Show' : 'Hide',
      icon: widget?.visible === false ? Eye : EyeOff,
    },
    { action: 'delete' as const, label: 'Delete', shortcut: '⌫', icon: Trash2, destructive: true },
  ]
  const left = Math.min(x, window.innerWidth - 210)
  const top = Math.min(y, window.innerHeight - 250)
  return (
    <div
      role="menu"
      aria-label="Widget actions"
      onPointerDown={(event) => event.stopPropagation()}
      style={{ left, top }}
      className="fixed z-[100] w-52 rounded-lg border border-slate-700 bg-[#111827] p-1.5 text-xs text-slate-200 shadow-2xl"
    >
      {items.map(({ action, label, shortcut, icon: Icon, destructive }) => (
        <button
          key={action}
          type="button"
          role="menuitem"
          onClick={() => onAction(action)}
          className={`flex w-full items-center gap-2 rounded px-2.5 py-2 text-left transition hover:bg-slate-700/70 ${destructive ? 'text-rose-400' : ''}`}
        >
          <Icon size={14} />
          <span className="flex-1">{label}</span>
          {shortcut && <span className="text-[10px] text-slate-500">{shortcut}</span>}
        </button>
      ))}
    </div>
  )
}

function defaultConfig(type: string): Record<string, unknown> {
  switch (type.toUpperCase()) {
    case 'TEXT':
      return { text: 'Text', fontSize: 16, color: '#f8fafc', align: 'center' }
    case 'BUTTON':
      return { text: 'Button', variant: 'primary' }
    case 'RECTANGLE':
    case 'ELLIPSE':
    case 'CIRCLE':
      return { fill: '#1e293b', stroke: '#64748b' }
    case 'INDICATOR':
      return { label: 'Status', state: 'off' }
    case 'GAUGE':
      return { min: 0, max: 100, value: 50, unit: '%' }
    default:
      return {}
  }
}
