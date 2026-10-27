import { useEffect, useMemo, type RefObject } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { screenCollaborationSocket } from '../services/screen-collaboration-socket.service'
import { selectCollaborationPeers, useCollaborationStore } from '../stores/collaboration.store'
import { selectWidgets } from '../stores/designer.selectors'
import { useDesignerStore } from '../stores/designer.store'
import { peerColor } from '../utils/collaboration.utils'

/** The local pointer is relayed at most this often. */
const CURSOR_SEND_MS = 40

interface CollaboratorsOverlayProps {
  /** Unscaled screen surface (screen pixels); its client rect is scaled by `zoom`. */
  canvasRef: RefObject<HTMLDivElement | null>
  /** Element receiving pointer moves over and around the canvas. */
  scrollportRef: RefObject<HTMLDivElement | null>
  zoom: number
}

/**
 * Other editors of the screen: their pointers with their names, and outlines
 * of the widgets they selected. Rendered in the zoomed stage (not inside the
 * clipped canvas), so pointers just outside the screen still show. Also
 * relays this editor's pointer in screen pixels.
 */
export function CollaboratorsOverlay({ canvasRef, scrollportRef, zoom }: CollaboratorsOverlayProps) {
  const peers = useCollaborationStore(useShallow((state) => Object.values(selectCollaborationPeers(state))))
  const widgets = useDesignerStore(selectWidgets)

  useEffect(() => {
    const scrollport = scrollportRef.current
    if (!scrollport) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let latest: { x: number; y: number } | null = null
    const send = () => {
      timer = undefined
      screenCollaborationSocket.sendCursor(latest)
    }
    const queue = (point: { x: number; y: number } | null) => {
      latest = point
      if (!useCollaborationStore.getState().selfPeerId) return
      if (point === null) {
        clearTimeout(timer)
        send()
      } else timer ??= setTimeout(send, CURSOR_SEND_MS)
    }
    const handleMove = (event: PointerEvent) => {
      const canvas = canvasRef.current
      if (!canvas || event.pointerType === 'touch') return
      const rect = canvas.getBoundingClientRect()
      const scale = rect.width / (canvas.offsetWidth || 1) || 1
      queue({
        x: Math.round((event.clientX - rect.left) / scale),
        y: Math.round((event.clientY - rect.top) / scale),
      })
    }
    const handleLeave = () => queue(null)
    scrollport.addEventListener('pointermove', handleMove, { passive: true })
    scrollport.addEventListener('pointerleave', handleLeave)
    return () => {
      scrollport.removeEventListener('pointermove', handleMove)
      scrollport.removeEventListener('pointerleave', handleLeave)
      clearTimeout(timer)
      screenCollaborationSocket.sendCursor(null)
    }
  }, [canvasRef, scrollportRef])

  const widgetsById = useMemo(() => new Map(widgets.map((widget) => [widget.id, widget])), [widgets])

  if (!peers.length) return null
  return (
    // The canvas is its own stacking context (scale transform), so sitting above it is enough.
    <div className="pointer-events-none absolute inset-0 z-10" aria-hidden="true">
      {peers.map((peer) => {
        const color = peerColor(peer.peerId)
        const name = peer.displayName || peer.username
        return (
          <div key={peer.peerId}>
            {peer.selectedIds.map((id, index) => {
              const widget = widgetsById.get(id)
              if (!widget) return null
              return (
                <div
                  key={id}
                  className="absolute rounded-sm border-2"
                  style={{
                    left: widget.x * zoom - 1,
                    top: widget.y * zoom - 1,
                    width: widget.width * zoom + 2,
                    height: widget.height * zoom + 2,
                    borderColor: color,
                    transform: widget.rotation ? `rotate(${widget.rotation}deg)` : undefined,
                  }}
                >
                  {index === 0 && (
                    <span
                      className="absolute -top-5 left-[-2px] max-w-40 truncate rounded-t-sm px-1.5 py-0.5 text-3xs leading-none font-medium text-primary-foreground"
                      style={{ backgroundColor: color }}
                    >
                      {name}
                    </span>
                  )}
                </div>
              )
            })}
            {peer.cursor && (
              <div
                className="absolute top-0 left-0 transition-transform duration-75 ease-linear"
                style={{ transform: `translate(${peer.cursor.x * zoom}px, ${peer.cursor.y * zoom}px)` }}
              >
                <svg width="18" height="18" viewBox="0 0 18 18" className="drop-shadow-sm">
                  <path
                    d="M1.5 1.5 L16 8.2 L9.4 9.6 L6.6 16 Z"
                    fill={color}
                    stroke="white"
                    strokeWidth="1.25"
                    strokeLinejoin="round"
                  />
                </svg>
                <span
                  className="absolute top-4 left-3.5 max-w-44 truncate rounded-md px-2 py-0.5 text-2xs font-medium whitespace-nowrap text-primary-foreground shadow-sm"
                  style={{ backgroundColor: color }}
                >
                  {name}
                </span>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
