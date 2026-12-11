/**
 * When a 3D scene draws: one frame per request (on demand), at most
 * `1000 / minFrameMs` frames per second while something keeps requesting
 * (animated parts, conveyors, orbiting), and none while the canvas is scrolled
 * or switched out of view: a request made then is kept for when it shows again.
 */
export class FramePacer {
  private frame = 0
  private last = 0
  private visible = true
  private pending = false
  private readonly observer?: IntersectionObserver

  constructor(
    private readonly draw: () => void,
    container: HTMLElement,
    /** Shortest gap between two frames (ms); 0 draws at the display rate. */
    private readonly minFrameMs = 0,
  ) {
    if (typeof IntersectionObserver === 'undefined') return
    this.observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1]
      if (!entry) return
      this.visible = entry.isIntersecting
      if (this.visible && this.pending) this.request()
    })
    this.observer.observe(container)
  }

  request() {
    if (this.frame) return
    if (!this.visible) {
      this.pending = true
      return
    }
    this.pending = false
    this.frame = requestAnimationFrame((now) => {
      this.frame = 0
      // Too early for the frame-rate cap: wait for a later display frame.
      if (this.minFrameMs && this.last && now - this.last < this.minFrameMs - 1) {
        this.request()
        return
      }
      this.last = now
      this.draw()
    })
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.observer?.disconnect()
  }
}
