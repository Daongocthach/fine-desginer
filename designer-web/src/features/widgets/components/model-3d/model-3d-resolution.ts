import type { WebGLRenderer } from 'three'

/** Frames further apart than this (ms) are on-demand renders, not an animation: the count restarts. */
const IDLE_GAP_MS = 250
/** Length of one frame-rate measurement (ms). */
const WINDOW_MS = 1500
const STEP = 0.25
const SLOW_FPS = 30
const FAST_FPS = 55

/**
 * Keeps continuous rendering (orbiting, animated parts) at 30–60 FPS on weak
 * GPUs: lowers the pixel ratio while the frame rate stays low and raises it
 * again once there is headroom. It never drops below the screen's own
 * resolution (that blurs); it only gives up the supersampling of HiDPI screens.
 */
export class AdaptiveResolution {
  readonly max: number
  readonly min: number
  private ratio: number
  private frames = 0
  private since = 0
  private last = 0

  constructor(
    private readonly renderer: Pick<WebGLRenderer, 'setPixelRatio'>,
    devicePixelRatio: number,
  ) {
    this.max = Math.min(devicePixelRatio || 1, 2)
    this.min = Math.min(devicePixelRatio || 1, 1)
    this.ratio = this.max
    renderer.setPixelRatio(this.ratio)
  }

  get pixelRatio() {
    return this.ratio
  }

  /** Counts a rendered frame at `now` (ms); adjusts the pixel ratio at the end of each measurement. */
  frame(now: number) {
    if (!this.last || now - this.last > IDLE_GAP_MS) {
      this.frames = 0
      this.since = now
    } else this.frames++
    this.last = now
    if (now - this.since < WINDOW_MS) return
    const fps = (this.frames * 1000) / (now - this.since)
    this.frames = 0
    this.since = now
    const next =
      fps < SLOW_FPS
        ? Math.max(this.min, this.ratio - STEP)
        : fps > FAST_FPS
          ? Math.min(this.max, this.ratio + STEP)
          : this.ratio
    if (Math.abs(next - this.ratio) < 0.01) return
    this.ratio = next
    this.renderer.setPixelRatio(next)
  }
}
