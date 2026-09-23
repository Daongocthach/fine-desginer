import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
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
  resizeHandle?: ResizeHandle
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
  affected: Array<{ id: string; x: number; y: number }>
  positions: Record<string, { x: number; y: number }>
}

type ResizeHandle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'

interface MarqueeState {
  startX: number
  startY: number
  x: number
  y: number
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
const MIN_WIDGET_SIZE = 20

const RESIZE_HANDLES: Array<{
  direction: ResizeHandle
  label: string
  className: string
  cursor: string
}> = [
  { direction: 'nw', label: 'Resize top left', className: '-left-1.5 -top-1.5', cursor: 'nwse-resize' },
  { direction: 'n', label: 'Resize top', className: 'left-1/2 -top-1.5 -translate-x-1/2', cursor: 'ns-resize' },
  { direction: 'ne', label: 'Resize top right', className: '-right-1.5 -top-1.5', cursor: 'nesw-resize' },
  { direction: 'e', label: 'Resize right', className: '-right-1.5 top-1/2 -translate-y-1/2', cursor: 'ew-resize' },
  { direction: 'se', label: 'Resize bottom right', className: '-bottom-1.5 -right-1.5', cursor: 'nwse-resize' },
  { direction: 's', label: 'Resize bottom', className: '-bottom-1.5 left-1/2 -translate-x-1/2', cursor: 'ns-resize' },
  { direction: 'sw', label: 'Resize bottom left', className: '-bottom-1.5 -left-1.5', cursor: 'nesw-resize' },
  { direction: 'w', label: 'Resize left', className: '-left-1.5 top-1/2 -translate-y-1/2', cursor: 'ew-resize' },
]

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
  const [marquee, setMarquee] = useState<MarqueeState | null>(null)
  const screen = state.screen
  const screenId = screen?.id
  const isPanMode = activeTool === 'pan' || spacePressed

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
      let next =
        current.kind === 'move'
          ? { ...current, x: snap(current.startX + dx), y: snap(current.startY + dy) }
          : resizeFromHandle(current, dx, dy, snap)
      if (current.kind === 'resize') {
        const resized = state.widgets.find((widget) => widget.id === current.id)
        const parent = resized?.parentWidgetId
          ? state.widgets.find((widget) => widget.id === resized.parentWidgetId)
          : null
        if (parent) {
          const right = Math.min(next.x + next.width, parent.x + parent.width)
          const bottom = Math.min(next.y + next.height, parent.y + parent.height)
          next.x = Math.max(next.x, parent.x)
          next.y = Math.max(next.y, parent.y)
          next.width = right - next.x
          next.height = bottom - next.y
        }
        if (resized?.type.toUpperCase() === 'GROUP') {
          const children = state.widgets.filter((widget) => widget.parentWidgetId === resized.id)
          if (children.length > 0) {
            const resizedRight = next.x + next.width
            const resizedBottom = next.y + next.height
            const childLeft = Math.min(...children.map((widget) => widget.x))
            const childTop = Math.min(...children.map((widget) => widget.y))
            const childRight = Math.max(...children.map((widget) => widget.x + widget.width))
            const childBottom = Math.max(...children.map((widget) => widget.y + widget.height))
            next.x = Math.min(next.x, childLeft)
            next.y = Math.min(next.y, childTop)
            next.width = Math.max(resizedRight, childRight) - next.x
            next.height = Math.max(resizedBottom, childBottom) - next.y
          }
        }
      }
      if (current.kind === 'move') {
        const primary = state.widgets.find((widget) => widget.id === current.id)
        const parent = primary?.parentWidgetId
          ? state.widgets.find((widget) => widget.id === primary.parentWidgetId)
          : null
        if (parent && current.affected.length === 1) {
          next = {
            ...next,
            x: Math.max(parent.x, Math.min(next.x, parent.x + parent.width - current.width)),
            y: Math.max(parent.y, Math.min(next.y, parent.y + parent.height - current.height)),
          }
        }
        let appliedDx = next.x - current.startX
        let appliedDy = next.y - current.startY
        const affectedIds = new Set(current.affected.map((item) => item.id))
        for (const item of current.affected) {
          const child = state.widgets.find((widget) => widget.id === item.id)
          const parent =
            child?.parentWidgetId && !affectedIds.has(child.parentWidgetId)
              ? state.widgets.find((widget) => widget.id === child.parentWidgetId)
              : null
          if (!child || !parent) continue
          appliedDx = Math.max(parent.x - item.x, Math.min(appliedDx, parent.x + parent.width - child.width - item.x))
          appliedDy = Math.max(parent.y - item.y, Math.min(appliedDy, parent.y + parent.height - child.height - item.y))
        }
        next.x = current.startX + appliedDx
        next.y = current.startY + appliedDy
        next.positions = Object.fromEntries(
          current.affected.map((item) => [item.id, { x: item.x + appliedDx, y: item.y + appliedDy }]),
        )
      }
      interactionRef.current = next
      setInteraction(next)
    }
    const handleUp = () => {
      const current = interactionRef.current
      if (!current) return
      if (current.kind === 'move')
        actions.replaceWidgets(
          state.widgets.map((widget) =>
            current.positions[widget.id] ? { ...widget, ...current.positions[widget.id] } : widget,
          ),
        )
      else
        actions.updateWidget(current.id, { x: current.x, y: current.y, width: current.width, height: current.height })
      interactionRef.current = null
      setInteraction(null)
    }
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
    }
  }, [actions, state.gridSize, state.snapToGrid, state.widgets, state.zoom])

  useEffect(() => {
    if (!marquee) return
    const move = (event: PointerEvent) => {
      const rect = canvasRef.current?.getBoundingClientRect()
      if (!rect) return
      setMarquee((current) =>
        current
          ? { ...current, x: (event.clientX - rect.left) / state.zoom, y: (event.clientY - rect.top) / state.zoom }
          : null,
      )
    }
    const up = () => {
      setMarquee((current) => {
        if (!current) return null
        const left = Math.min(current.startX, current.x),
          top = Math.min(current.startY, current.y)
        const right = Math.max(current.startX, current.x),
          bottom = Math.max(current.startY, current.y)
        actions.select(
          state.widgets
            .filter(
              (widget) =>
                widget.x < right &&
                widget.x + widget.width > left &&
                widget.y < bottom &&
                widget.y + widget.height > top,
            )
            .map((widget) => widget.id),
        )
        return null
      })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
  }, [actions, marquee, state.widgets, state.zoom])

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
  ) {
    if (isPanMode) return
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    actions.select([widget.id], event.shiftKey)
    onWidgetSelect?.(widget.id)
    if (widget.locked) return
    const descendantIds = new Set<string>()
    if (widget.type.toUpperCase() === 'GROUP') {
      let changed = true
      while (changed) {
        changed = false
        for (const item of state.widgets)
          if (
            item.parentWidgetId &&
            (item.parentWidgetId === widget.id || descendantIds.has(item.parentWidgetId)) &&
            !descendantIds.has(item.id)
          ) {
            descendantIds.add(item.id)
            changed = true
          }
      }
    }
    const affectedWidgets =
      kind === 'move'
        ? state.widgets.filter(
            (item) =>
              item.id === widget.id ||
              descendantIds.has(item.id) ||
              (state.selectedIds.length > 1 &&
                state.selectedIds.includes(widget.id) &&
                state.selectedIds.includes(item.id)),
          )
        : [widget]
    const next: Interaction = {
      id: widget.id,
      kind,
      resizeHandle,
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
      affected: affectedWidgets.map((item) => ({ id: item.id, x: item.x, y: item.y })),
      positions: Object.fromEntries(affectedWidgets.map((item) => [item.id, { x: item.x, y: item.y }])),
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
      const nextZoom = Math.min(4, Math.max(0.1, state.zoom * zoomFactor))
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
      const x = snap((event.clientX - rect.left) / state.zoom - width / 2)
      const y = snap((event.clientY - rect.top) / state.zoom - height / 2)
      const parent = [...state.widgets]
        .reverse()
        .find(
          (widget) =>
            widget.type.toUpperCase() === 'GROUP' &&
            x >= widget.x &&
            y >= widget.y &&
            x + width <= widget.x + widget.width &&
            y + height <= widget.y + widget.height,
        )
      actions.addWidget({
        screenId: screen.id,
        type: payload.type === 'circle' ? 'ELLIPSE' : payload.type,
        name: payload.type,
        parentWidgetId: parent?.id ?? null,
        x,
        y,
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
    <section className="flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-200/70 dark:bg-[#050912]">
      <div
        ref={scrollportRef}
        className={`flex-1 overflow-auto ${isPanMode ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'}`}
        onClick={() => !isPanMode && actions.clearSelection()}
        onPointerDown={beginPan}
        onPointerMove={movePan}
        onPointerUp={endPan}
        onPointerCancel={endPan}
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
                role="region"
                aria-label="Designer canvas surface"
                onDragOver={(event) => {
                  event.preventDefault()
                  event.dataTransfer.dropEffect = 'copy'
                }}
                onDrop={handleDrop}
                onPointerDown={(event) => {
                  if (activeTool !== 'select' || event.button !== 0 || event.target !== event.currentTarget) return
                  const rect = event.currentTarget.getBoundingClientRect()
                  const x = (event.clientX - rect.left) / state.zoom,
                    y = (event.clientY - rect.top) / state.zoom
                  actions.clearSelection()
                  setMarquee({ startX: x, startY: y, x, y })
                }}
                style={{
                  width: screen.width,
                  height: screen.height,
                  transform: `scale(${state.zoom})`,
                  transformOrigin: 'top left',
                  backgroundColor: screen.background || '#0B1220',
                  backgroundImage: showGrid
                    ? `linear-gradient(to right, ${gridColor}26 1px, transparent 1px), linear-gradient(to bottom, ${gridColor}26 1px, transparent 1px)`
                    : 'none',
                  backgroundSize: `${state.gridSize}px ${state.gridSize}px`,
                }}
                className="absolute left-0 top-0 overflow-hidden border border-slate-300 shadow-2xl dark:border-slate-700"
              >
                {state.widgets.map((widget) => {
                  const live =
                    interaction?.kind === 'resize' && interaction.id === widget.id
                      ? { x: interaction.x, y: interaction.y }
                      : interaction?.positions[widget.id]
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
                        width: interaction?.id === widget.id ? interaction.width : widget.width,
                        height: interaction?.id === widget.id ? interaction.height : widget.height,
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
                      {selected &&
                        !widget.locked &&
                        RESIZE_HANDLES.map((handle) => (
                          <button
                            key={handle.direction}
                            type="button"
                            aria-label={handle.label}
                            onPointerDown={(event) => beginInteraction(event, widget, 'resize', handle.direction)}
                            className={`absolute z-10 h-3 w-3 touch-none rounded-sm border border-white bg-blue-500 ${handle.className}`}
                            style={{ cursor: handle.cursor }}
                          />
                        ))}
                    </div>
                  )
                })}
                {interaction?.kind === 'move' && (
                  <DistanceGuides
                    x={interaction.x}
                    y={interaction.y}
                    width={interaction.width}
                    height={interaction.height}
                  />
                )}
                {marquee && (
                  <div
                    className="pointer-events-none absolute border border-blue-500 bg-blue-500/15"
                    style={{
                      left: Math.min(marquee.startX, marquee.x),
                      top: Math.min(marquee.startY, marquee.y),
                      width: Math.abs(marquee.x - marquee.startX),
                      height: Math.abs(marquee.y - marquee.startY),
                      zIndex: 100000,
                    }}
                  />
                )}
                {state.widgets.length === 0 && (
                  <div className="pointer-events-none absolute inset-0 grid place-items-center text-center text-sm text-slate-400 dark:text-slate-500">
                    <div>
                      <Grid3X3 className="mx-auto mb-2" size={28} />
                      Kéo component từ sidebar vào đây hoặc nhập JSON rồi lưu
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">Đang tải màn hình…</p>
          )}
        </div>
      </div>

      <footer className="flex h-9 shrink-0 items-center justify-between border-t border-slate-200 bg-white px-4 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-[#080e1a] dark:text-slate-400">
        <span>
          {screen ? `${screen.width} × ${screen.height}` : '—'} · Grid {state.gridSize}px
        </span>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            aria-label="Zoom out"
            onClick={() => actions.setZoom(state.zoom - 0.25)}
          >
            <Minus size={13} />
          </Button>
          <span className="w-10 text-center font-mono font-medium text-slate-800 dark:text-slate-200">
            {Math.round(state.zoom * 100)}%
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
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
    width = right - x
  } else if (handle.includes('e')) {
    width = Math.max(MIN_WIDGET_SIZE, snap(interaction.startWidth + dx))
  }

  if (handle.includes('n')) {
    y = Math.min(snap(interaction.startY + dy), bottom - MIN_WIDGET_SIZE)
    height = bottom - y
  } else if (handle.includes('s')) {
    height = Math.max(MIN_WIDGET_SIZE, snap(interaction.startHeight + dy))
  }

  return { ...interaction, x, y, width, height }
}

function DistanceGuides({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
  const horizontalLeft = Math.min(0, x)
  const horizontalWidth = Math.abs(x)
  const verticalTop = Math.min(0, y)
  const verticalHeight = Math.abs(y)
  const guideClass = 'pointer-events-none absolute z-[99999] bg-cyan-400'
  const labelClass =
    'absolute rounded bg-cyan-500 px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-white shadow'

  return (
    <div className="pointer-events-none absolute inset-0 z-[99999]" aria-hidden="true">
      <div
        className={`${guideClass} h-px`}
        style={{ left: horizontalLeft, top: y + height / 2, width: horizontalWidth }}
      >
        <span
          className={`${labelClass} left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2`}
        >{`${Math.round(x)} px`}</span>
      </div>
      <div className={`${guideClass} w-px`} style={{ left: x + width / 2, top: verticalTop, height: verticalHeight }}>
        <span
          className={`${labelClass} left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap`}
        >{`${Math.round(y)} px`}</span>
      </div>
    </div>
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
      className="fixed z-[100] w-52 rounded-lg border border-slate-200 bg-white p-1.5 text-xs text-slate-700 shadow-2xl dark:border-slate-700 dark:bg-[#111827] dark:text-slate-200"
    >
      {items.map(({ action, label, shortcut, icon: Icon, destructive }) => (
        <button
          key={action}
          type="button"
          role="menuitem"
          onClick={() => onAction(action)}
          className={`flex w-full items-center gap-2 rounded px-2.5 py-2 text-left transition hover:bg-slate-100 dark:hover:bg-slate-700/70 ${destructive ? 'text-rose-600 dark:text-rose-400' : ''}`}
        >
          <Icon size={14} className={destructive ? 'text-rose-600 dark:text-rose-400' : ''} />
          <span className="flex-1">{label}</span>
          {shortcut && <span className="text-[10px] text-slate-400 dark:text-slate-500">{shortcut}</span>}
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
