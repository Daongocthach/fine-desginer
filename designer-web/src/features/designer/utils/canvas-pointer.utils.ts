/**
 * Where the mouse is over the design canvas, so a paste can land under it.
 * Kept outside React state: it changes on every pointer move.
 */
export interface ClientPoint {
  clientX: number
  clientY: number
}

export interface CanvasPoint {
  x: number
  y: number
}

let trackedPointer: ClientPoint | null = null
let canvasElement: HTMLElement | null = null

/** Records the pointer while it is over the canvas viewport; `null` once it leaves. */
export function trackCanvasPointer(point: ClientPoint | null): void {
  trackedPointer = point
}

/** The design surface whose coordinates the pointer maps to. */
export function registerCanvasElement(element: HTMLElement | null): void {
  canvasElement = element
}

/**
 * Design coordinates of `point`, or of the tracked pointer when none is given.
 * Read against the canvas's current position, so scrolling since the move is respected.
 * Null when there is no point or no canvas.
 */
export function toCanvasPoint(zoom: number, point?: ClientPoint | null): CanvasPoint | null {
  const target = point ?? trackedPointer
  const rect = canvasElement?.getBoundingClientRect()
  if (!target || !rect || !(zoom > 0)) return null
  return {
    x: (target.clientX - rect.left) / zoom,
    y: (target.clientY - rect.top) / zoom,
  }
}
