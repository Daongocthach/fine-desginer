import { describe, expect, it } from 'vitest'
import { resizePipeAlongAxis, scalePipeLength } from './pipe-resize.utils'

const horizontal = { orientation: 'horizontal' as const }
const vertical = { orientation: 'vertical' as const }
const frame = { x: 100, y: 200, width: 120, height: 28 }

/** Canvas position of the left end of the horizontal pipe (its axis passes the frame center). */
function endPoint(
  f: typeof frame,
  rotation: number,
  which: 'start' | 'end',
  orientation: 'horizontal' | 'vertical' = 'horizontal',
) {
  const radians = (rotation * Math.PI) / 180
  const half = (orientation === 'horizontal' ? f.width : f.height) / 2
  const ux = orientation === 'horizontal' ? Math.cos(radians) : -Math.sin(radians)
  const uy = orientation === 'horizontal' ? Math.sin(radians) : Math.cos(radians)
  const sign = which === 'end' ? 1 : -1
  return { x: f.x + f.width / 2 + sign * ux * half, y: f.y + f.height / 2 + sign * uy * half }
}

describe('resizePipeAlongAxis', () => {
  it('extends a horizontal pipe from the right end and keeps the left end and the thickness', () => {
    const next = resizePipeAlongAxis({
      frame,
      rotation: 0,
      spec: horizontal,
      handle: 'e',
      dx: 180,
      dy: 40,
      minLength: 20,
    })
    expect(next).toEqual({ x: 100, y: 200, width: 300, height: 28 })
  })

  it('extends from the left end and keeps the right end', () => {
    const next = resizePipeAlongAxis({
      frame,
      rotation: 0,
      spec: horizontal,
      handle: 'w',
      dx: -180,
      dy: 0,
      minLength: 20,
    })
    expect(next).toEqual({ x: -80, y: 200, width: 300, height: 28 })
    expect(next.x + next.width).toBe(frame.x + frame.width)
  })

  it('resizes a vertical pipe with the top and bottom handles only', () => {
    const pipe = { x: 50, y: 50, width: 28, height: 120 }
    expect(
      resizePipeAlongAxis({ frame: pipe, rotation: 0, spec: vertical, handle: 's', dx: 30, dy: 180, minLength: 20 }),
    ).toEqual({
      x: 50,
      y: 50,
      width: 28,
      height: 300,
    })
    const top = resizePipeAlongAxis({
      frame: pipe,
      rotation: 0,
      spec: vertical,
      handle: 'n',
      dx: 0,
      dy: -100,
      minLength: 20,
    })
    expect(top).toEqual({ x: 50, y: -50, width: 28, height: 220 })
    // Handles of the other axis do nothing.
    expect(
      resizePipeAlongAxis({ frame: pipe, rotation: 0, spec: vertical, handle: 'e', dx: 99, dy: 99, minLength: 20 }),
    ).toBe(pipe)
  })

  it('never goes below the minimum length', () => {
    const next = resizePipeAlongAxis({
      frame,
      rotation: 0,
      spec: horizontal,
      handle: 'e',
      dx: -500,
      dy: 0,
      minLength: 33,
    })
    expect(next.width).toBe(33)
    expect(next.x).toBe(100)
  })

  it('applies the maximum length and the grid snap to the length', () => {
    const snapped = resizePipeAlongAxis({
      frame,
      rotation: 0,
      spec: horizontal,
      handle: 'e',
      dx: 17,
      dy: 0,
      minLength: 20,
      snapLength: (value) => Math.round(value / 10) * 10,
    })
    expect(snapped.width).toBe(140)
    const capped = resizePipeAlongAxis({
      frame,
      rotation: 0,
      spec: horizontal,
      handle: 'e',
      dx: 900,
      dy: 0,
      minLength: 20,
      maxLength: 400,
    })
    expect(capped.width).toBe(400)
  })

  it.each([30, 90, 135, 270])('follows the pointer along the axis of a pipe rotated by %i degrees', (rotation) => {
    const radians = (rotation * Math.PI) / 180
    // The pointer moves 80 px along the pipe's own direction.
    const dx = Math.cos(radians) * 80
    const dy = Math.sin(radians) * 80
    const next = resizePipeAlongAxis({ frame, rotation, spec: horizontal, handle: 'e', dx, dy, minLength: 20 })
    expect(next.width).toBe(200)
    expect(next.height).toBe(28)
    const before = endPoint(frame, rotation, 'start')
    const after = endPoint(next, rotation, 'start')
    // The opposite end did not move on the canvas.
    expect(after.x).toBeCloseTo(before.x, 0)
    expect(after.y).toBeCloseTo(before.y, 0)
    const dragged = endPoint(next, rotation, 'end')
    expect(dragged.x).toBeCloseTo(endPoint(frame, rotation, 'end').x + dx, 0)
    expect(dragged.y).toBeCloseTo(endPoint(frame, rotation, 'end').y + dy, 0)
  })

  it('ignores the part of the pointer movement that is across the pipe', () => {
    // Rotated by 90 degrees the pipe points down; moving sideways changes nothing.
    const next = resizePipeAlongAxis({
      frame,
      rotation: 90,
      spec: horizontal,
      handle: 'e',
      dx: 120,
      dy: 0,
      minLength: 20,
    })
    expect(next.width).toBe(120)
  })

  it('keeps the fixed end of a rotated vertical pipe', () => {
    const pipe = { x: 300, y: 100, width: 28, height: 120 }
    const next = resizePipeAlongAxis({
      frame: pipe,
      rotation: 45,
      spec: vertical,
      handle: 's',
      dx: 0,
      dy: 100,
      minLength: 20,
    })
    const start = (f: typeof pipe) => endPoint({ ...f }, 45, 'start', 'vertical')
    expect(start(next).x).toBeCloseTo(start(pipe).x, 0)
    expect(start(next).y).toBeCloseTo(start(pipe).y, 0)
    expect(next.height).toBeCloseTo(120 + 100 * Math.cos(Math.PI / 4), 0)
  })

  it('gives the same result at any zoom once the pointer delta is in canvas units', () => {
    const zoom = 2
    const clientDx = 360
    const next = resizePipeAlongAxis({
      frame,
      rotation: 0,
      spec: horizontal,
      handle: 'e',
      dx: clientDx / zoom,
      dy: 0,
      minLength: 20,
    })
    expect(next.width).toBe(300)
  })
})

describe('scalePipeLength', () => {
  it('scales only the length of a pipe in a resized selection', () => {
    const scaled = { x: 50, y: 100, width: 240, height: 56 }
    expect(scalePipeLength(horizontal, frame, scaled, 20)).toEqual({ x: 50, y: 114, width: 240, height: 28 })
    expect(scalePipeLength(horizontal, frame, { ...scaled, width: 10 }, 20).width).toBe(20)
    const pipe = { x: 0, y: 0, width: 28, height: 100 }
    expect(scalePipeLength(vertical, pipe, { x: 0, y: 0, width: 56, height: 300 }, 20)).toEqual({
      x: 14,
      y: 0,
      width: 28,
      height: 300,
    })
  })
})
