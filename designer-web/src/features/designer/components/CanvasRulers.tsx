import { memo, useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

/** Thickness of both rulers in CSS pixels. */
export const RULER_SIZE = 18

const STEPS = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000]
/** Labelled ticks are at least this many CSS pixels apart. */
const MIN_LABEL_SPACING = 56

interface CanvasRulersProps {
  scrollportRef: RefObject<HTMLDivElement | null>
  canvasRef: RefObject<HTMLDivElement | null>
  zoom: number
  /** Selection bounds in screen pixels, highlighted on both rulers. */
  selection?: { x: number; y: number; width: number; height: number } | null
}

function tickStep(zoom: number): number {
  return STEPS.find((step) => step * zoom >= MIN_LABEL_SPACING) ?? STEPS[STEPS.length - 1]
}

function prepare(canvas: HTMLCanvasElement, width: number, height: number) {
  const ratio = window.devicePixelRatio || 1
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
  }
  const context = canvas.getContext('2d')
  context?.setTransform(ratio, 0, 0, ratio, 0, 0)
  context?.clearRect(0, 0, width, height)
  return context
}

/**
 * Horizontal and vertical rulers in screen pixels along the top and left edge
 * of the canvas viewport. Drawn on 2D canvases, redrawn on scroll, resize and
 * zoom without re-rendering React.
 */
export const CanvasRulers = memo(function CanvasRulers({
  scrollportRef,
  canvasRef,
  zoom,
  selection,
}: CanvasRulersProps) {
  const topRef = useRef<HTMLCanvasElement>(null)
  const leftRef = useRef<HTMLCanvasElement>(null)
  const frameRef = useRef<number | null>(null)

  const draw = useCallback(() => {
    frameRef.current = null
    const scrollport = scrollportRef.current
    const stage = canvasRef.current
    const top = topRef.current
    const left = leftRef.current
    if (!scrollport || !stage || !top || !left) return
    const viewport = scrollport.getBoundingClientRect()
    const surface = stage.getBoundingClientRect()
    const originX = surface.left - viewport.left
    const originY = surface.top - viewport.top
    const width = scrollport.clientWidth
    const height = scrollport.clientHeight
    const style = getComputedStyle(top)
    const textColor = style.color
    const accent = style.getPropertyValue('--ruler-accent').trim() || 'rgba(59,130,246,0.25)'
    const step = tickStep(zoom)
    const minor = step / (step % 5 === 0 ? 5 : 2)

    const horizontal = prepare(top, width, RULER_SIZE)
    const vertical = prepare(left, RULER_SIZE, height)
    if (!horizontal || !vertical) return

    for (const [context, length, origin, isTop] of [
      [horizontal, width, originX, true],
      [vertical, height, originY, false],
    ] as const) {
      if (selection) {
        context.fillStyle = accent
        const start = origin + (isTop ? selection.x : selection.y) * zoom
        const size = (isTop ? selection.width : selection.height) * zoom
        if (isTop) context.fillRect(start, 0, size, RULER_SIZE)
        else context.fillRect(0, start, RULER_SIZE, size)
      }
      context.strokeStyle = textColor
      context.globalAlpha = 0.55
      context.fillStyle = textColor
      context.lineWidth = 1
      context.font = '9px ui-monospace, SFMono-Regular, Menlo, monospace'
      const first = Math.floor(-origin / zoom / minor) * minor
      const last = (length - origin) / zoom
      context.beginPath()
      for (let value = first; value <= last; value += minor) {
        const position = Math.round(origin + value * zoom) + 0.5
        const major = Math.abs(value % step) < 1e-6
        const tick = major ? RULER_SIZE : RULER_SIZE * 0.3
        if (isTop) {
          context.moveTo(position, RULER_SIZE)
          context.lineTo(position, RULER_SIZE - tick)
        } else {
          context.moveTo(RULER_SIZE, position)
          context.lineTo(RULER_SIZE - tick, position)
        }
        if (major) {
          context.globalAlpha = 1
          const label = String(Math.round(value))
          if (isTop) context.fillText(label, position + 3, 9)
          else {
            context.save()
            context.translate(9, position + 3)
            context.rotate(-Math.PI / 2)
            context.textAlign = 'right'
            context.fillText(label, 0, 0)
            context.restore()
          }
          context.globalAlpha = 0.55
        }
      }
      if (isTop) {
        context.moveTo(0, RULER_SIZE - 0.5)
        context.lineTo(length, RULER_SIZE - 0.5)
      } else {
        context.moveTo(RULER_SIZE - 0.5, 0)
        context.lineTo(RULER_SIZE - 0.5, length)
      }
      context.stroke()
      context.globalAlpha = 1
    }
  }, [canvasRef, scrollportRef, selection, zoom])

  const schedule = useCallback(() => {
    if (frameRef.current === null) frameRef.current = window.requestAnimationFrame(draw)
  }, [draw])

  useLayoutEffect(() => {
    draw()
  }, [draw])

  useEffect(() => {
    const scrollport = scrollportRef.current
    if (!scrollport) return
    scrollport.addEventListener('scroll', schedule, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
    observer?.observe(scrollport)
    return () => {
      scrollport.removeEventListener('scroll', schedule)
      observer?.disconnect()
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current)
      frameRef.current = null
    }
  }, [schedule, scrollportRef])

  return (
    <>
      <canvas
        ref={topRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 z-30 bg-background/90 text-muted-foreground [--ruler-accent:rgba(59,130,246,0.22)]"
        style={{ height: RULER_SIZE }}
      />
      <canvas
        ref={leftRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 z-30 bg-background/90 text-muted-foreground [--ruler-accent:rgba(59,130,246,0.22)]"
        style={{ width: RULER_SIZE }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 z-30 border-b border-r border-border bg-background"
        style={{ width: RULER_SIZE, height: RULER_SIZE }}
      />
    </>
  )
})
