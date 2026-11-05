import { describe, expect, it } from 'vitest'
import { placePaletteWidget } from './canvas-drop.utils'

describe('palette placement without smart alignment', () => {
  it('keeps the pointer position near the canvas center', () => {
    const result = placePaletteWidget({ type: 'BUTTON', defaultSize: { width: 100, height: 40 } }, 497, 298, {
      screen: { width: 1000, height: 600 },
      widgets: [],
      snapToGrid: false,
      gridSize: 10,
    })
    expect(result).toMatchObject({ x: 447, y: 278 })
  })

  it('still snaps to the grid when enabled', () => {
    const result = placePaletteWidget({ type: 'BUTTON', defaultSize: { width: 100, height: 40 } }, 497, 298, {
      screen: { width: 1000, height: 600 },
      widgets: [],
      snapToGrid: true,
      gridSize: 10,
    })
    expect(result).toMatchObject({ x: 450, y: 280 })
  })
})
