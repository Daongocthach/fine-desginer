import { describe, expect, it } from 'vitest'
import { calculateSmartResize, calculateSmartSnap } from './smart-guides.utils'

describe('calculateSmartResize with decimal precision', () => {
  it('resizes with 0.1 decimal precision when not snapped to grid or guides', () => {
    const result = calculateSmartResize({
      handle: 'se',
      startX: 100,
      startY: 100,
      startWidth: 80,
      startHeight: 60,
      dx: 15.3,
      dy: 22.7,
      targets: [],
      canvasWidth: 1920,
      canvasHeight: 1080,
      snapToGrid: false,
    })

    expect(result.width).toBe(95.3)
    expect(result.height).toBe(82.7)
  })

  it('resizes west and north handles with 0.1 decimal precision', () => {
    const result = calculateSmartResize({
      handle: 'nw',
      startX: 100,
      startY: 100,
      startWidth: 80,
      startHeight: 60,
      dx: 5.4,
      dy: 3.2,
      targets: [],
      canvasWidth: 1920,
      canvasHeight: 1080,
      snapToGrid: false,
    })

    expect(result.x).toBe(105.4)
    expect(result.y).toBe(103.2)
    expect(result.width).toBe(74.6)
    expect(result.height).toBe(56.8)
  })
})

describe('calculateSmartSnap with decimal precision', () => {
  it('moves with 0.1 decimal precision when unconstrained', () => {
    const result = calculateSmartSnap({
      dragged: { x: 120.3, y: 150.7, width: 80, height: 60 },
      targets: [],
      canvasWidth: 1920,
      canvasHeight: 1080,
      snapToGrid: false,
    })

    expect(result.x).toBe(120.3)
    expect(result.y).toBe(150.7)
  })
})
