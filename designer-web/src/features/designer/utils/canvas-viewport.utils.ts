export const CANVAS_HORIZONTAL_GUTTER = 384
export const CANVAS_VERTICAL_GUTTER = 192
/** Relative change of finger distance before a two-finger pan also zooms. */
export const PINCH_ZOOM_DEAD_ZONE = 0.04

export interface ZoomAnchor {
  clientX: number
  clientY: number
  canvasX: number
  canvasY: number
}

/**
 * Two-finger pan/zoom. During the gesture only a CSS transform on the stage
 * changes (compositor work, no React render or layout); zoom and scroll are
 * committed once when a finger lifts.
 */
export interface PinchState {
  touchIds: [number, number]
  initialDistance: number
  initialZoom: number
  zooming: boolean
  /** Canvas-space point under the fingers' midpoint when the gesture started. */
  anchorX: number
  anchorY: number
  /** Untransformed client position of the canvas when the gesture started. */
  startLeft: number
  startTop: number
  /** Scroll geometry that bounds where the canvas can be after the commit. */
  scrollportLeft: number
  scrollportTop: number
  viewportWidth: number
  viewportHeight: number
  gutterX: number
  gutterY: number
  screenWidth: number
  screenHeight: number
  /** Latest gesture result: zoom and the canvas client position. */
  zoom: number
  left: number
  top: number
  latest: { x1: number; y1: number; x2: number; y2: number } | null
  frame: number | null
}

export function clearStageTransform(stage: HTMLElement | null) {
  if (!stage) return
  stage.style.transform = ''
  stage.style.transformOrigin = ''
  stage.style.willChange = ''
}

/** Scrolls so that canvas point (canvasX, canvasY) lands on client point (clientX, clientY). */
export function scrollToAnchor(scrollport: HTMLElement, canvas: HTMLElement, anchor: ZoomAnchor, zoom: number) {
  const canvasRect = canvas.getBoundingClientRect()
  scrollport.scrollLeft += canvasRect.left + anchor.canvasX * zoom - anchor.clientX
  scrollport.scrollTop += canvasRect.top + anchor.canvasY * zoom - anchor.clientY
}

/** Scrolls so that the canvas is centered in the scrollport. */
export function centerInScrollport(scrollport: HTMLElement, canvas: HTMLElement) {
  const viewportRect = scrollport.getBoundingClientRect()
  const canvasRect = canvas.getBoundingClientRect()
  scrollport.scrollLeft += canvasRect.left - viewportRect.left + canvasRect.width / 2 - scrollport.clientWidth / 2
  scrollport.scrollTop += canvasRect.top - viewportRect.top + canvasRect.height / 2 - scrollport.clientHeight / 2
}

import { paintFallbackColor } from '@/common/utils/color-paint.utils'

/** Grid lines are drawn translucent: a 6-digit hex colour gets an alpha suffix. */
export function gridLineColor(gridColor: string | undefined) {
  const c = paintFallbackColor(gridColor, '#94a3b8')
  return /^#[0-9a-fA-F]{6}$/.test(c) ? `${c}26` : c
}
