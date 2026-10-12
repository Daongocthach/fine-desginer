/**
 * Resize of a smart-resize SCADA pipe by dragging one end (see widgets/utils/scada-stretch.utils.ts).
 *
 * Only the length changes, along the pipe's own axis. The drag is projected on that axis, so a
 * rotated pipe follows the pointer along its direction, and the opposite end stays where it is on
 * the canvas (the frame center moves by half the change of length). The pointer delta is in canvas
 * units (already divided by the zoom).
 */
import type { ScadaStretchSpec } from '@/features/widgets/constants/scada-stretch.constants'

export type PipeHandle = 'e' | 'w' | 'n' | 's'

export interface PipeFrame {
  x: number
  y: number
  width: number
  height: number
}

export interface PipeResizeInput {
  frame: PipeFrame
  /** Rotation of the widget in degrees (clockwise), the same as `DesignerWidget.rotation`. */
  rotation: number
  spec: Pick<ScadaStretchSpec, 'orientation'>
  handle: PipeHandle
  /** Pointer movement since the gesture started, in canvas units. */
  dx: number
  dy: number
  /** Shortest length the pipe may have. */
  minLength: number
  /** Longest length (e.g. what fits in the screen); optional. */
  maxLength?: number
  /** Snaps the new length (grid). */
  snapLength?: (length: number) => number
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

export function pipeHandleMatches(spec: Pick<ScadaStretchSpec, 'orientation'>, handle: PipeHandle): boolean {
  return spec.orientation === 'horizontal' ? handle === 'e' || handle === 'w' : handle === 'n' || handle === 's'
}

/**
 * New frame for a drag of `handle`. A handle that is not on the pipe's axis, or any 0 delta,
 * returns the frame unchanged.
 */
export function resizePipeAlongAxis(input: PipeResizeInput): PipeFrame {
  const { frame, rotation, spec, handle, dx, dy, minLength, maxLength, snapLength } = input
  if (!pipeHandleMatches(spec, handle)) return frame
  const horizontal = spec.orientation === 'horizontal'
  const radians = (rotation * Math.PI) / 180
  // Unit vector of the pipe axis on the canvas, pointing from the start (left/top) to the end.
  const ux = horizontal ? Math.cos(radians) : -Math.sin(radians)
  const uy = horizontal ? Math.sin(radians) : Math.cos(radians)
  const length = horizontal ? frame.width : frame.height
  const along = dx * ux + dy * uy
  const growsAtEnd = handle === 'e' || handle === 's'
  let next = growsAtEnd ? length + along : length - along
  if (snapLength) next = snapLength(next)
  next = Math.max(minLength, next)
  if (maxLength !== undefined) next = Math.min(Math.max(minLength, maxLength), next)
  next = round1(next)
  const change = next - length
  // The fixed end stays: the center moves half of the change toward the dragged side.
  const shift = (growsAtEnd ? change : -change) / 2
  const centerX = frame.x + frame.width / 2 + ux * shift
  const centerY = frame.y + frame.height / 2 + uy * shift
  const width = horizontal ? next : frame.width
  const height = horizontal ? frame.height : next
  return { x: round1(centerX - width / 2), y: round1(centerY - height / 2), width, height }
}

/**
 * Frame of a pipe inside a scaled multi-selection: the length follows the scale of the long
 * axis, the short side and the thickness stay as they are, centered where the scaled frame is.
 */
export function scalePipeLength(
  spec: Pick<ScadaStretchSpec, 'orientation'>,
  frame: PipeFrame,
  scaled: PipeFrame,
  minLength: number,
): PipeFrame {
  const horizontal = spec.orientation === 'horizontal'
  const length = Math.max(minLength, horizontal ? scaled.width : scaled.height)
  const centerX = scaled.x + scaled.width / 2
  const centerY = scaled.y + scaled.height / 2
  const width = horizontal ? length : frame.width
  const height = horizontal ? frame.height : length
  return {
    x: round1(centerX - width / 2),
    y: round1(centerY - height / 2),
    width: round1(width),
    height: round1(height),
  }
}
