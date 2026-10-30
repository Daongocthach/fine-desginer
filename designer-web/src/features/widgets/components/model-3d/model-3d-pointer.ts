/** A press that moves further than this (pixels) is an orbit, not a click. */
const CLICK_SLOP = 4

export interface ScenePointerHandlers {
  /** A click (press and release in place) at a client position. */
  click: (clientX: number, clientY: number) => void
  /** The pointer rests at a client position (at most once per frame, while hovering is on). */
  hover: (clientX: number, clientY: number) => void
  /** The pointer left the canvas (or hovering was turned off). */
  leave: () => void
  /** A gizmo drag owns the pointer: no click. */
  busy?: () => boolean
}

/**
 * Pointer input of a 3D canvas: a click is a press and release in place (a
 * drag orbits), and hovering reports the pointer once per animation frame.
 */
export class ScenePointer {
  private pressed?: { x: number; y: number }
  private hoverEnabled = false
  private hoverFrame = 0
  private hoverAt?: { x: number; y: number }

  constructor(
    private readonly element: HTMLElement,
    private readonly handlers: ScenePointerHandlers,
  ) {
    element.addEventListener('pointerdown', this.down)
    element.addEventListener('pointerup', this.up)
    element.addEventListener('pointermove', this.move)
    element.addEventListener('pointerleave', this.leave)
  }

  setHoverEnabled(enabled: boolean) {
    this.hoverEnabled = enabled
    if (!enabled) this.leave()
  }

  dispose() {
    this.element.removeEventListener('pointerdown', this.down)
    this.element.removeEventListener('pointerup', this.up)
    this.element.removeEventListener('pointermove', this.move)
    this.element.removeEventListener('pointerleave', this.leave)
    cancelAnimationFrame(this.hoverFrame)
  }

  private readonly down = (event: PointerEvent) => {
    this.pressed = event.button === 0 ? { x: event.clientX, y: event.clientY } : undefined
  }

  private readonly up = (event: PointerEvent) => {
    const pressed = this.pressed
    this.pressed = undefined
    if (!pressed || Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > CLICK_SLOP) return
    if (this.handlers.busy?.()) return
    this.handlers.click(event.clientX, event.clientY)
  }

  private readonly move = (event: PointerEvent) => {
    if (!this.hoverEnabled || this.pressed) return
    this.hoverAt = { x: event.clientX, y: event.clientY }
    if (this.hoverFrame) return
    this.hoverFrame = requestAnimationFrame(() => {
      this.hoverFrame = 0
      if (this.hoverAt) this.handlers.hover(this.hoverAt.x, this.hoverAt.y)
    })
  }

  private readonly leave = () => {
    this.hoverAt = undefined
    this.handlers.leave()
  }
}
