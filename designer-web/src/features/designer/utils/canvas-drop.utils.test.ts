import { describe, expect, it } from 'vitest'
import { placePaletteWidget, repeaterTemplateText } from './canvas-drop.utils'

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

describe('repeater template on drop', () => {
  it('adds one centred TEXT widget filling the item cell, parented to the repeater', () => {
    const repeater = {
      id: 'rep-1',
      screenId: 'screen-1',
      type: 'REPEATER',
      x: 40,
      y: 60,
      width: 360,
      height: 240,
      config: { itemWidth: 300, itemHeight: 48 },
    }
    expect(repeaterTemplateText(repeater, 5)).toMatchObject({
      screenId: 'screen-1',
      type: 'TEXT',
      parentWidgetId: 'rep-1',
      x: 40,
      y: 60,
      width: 300,
      height: 48,
      zIndex: 5,
      config: { text: '{{value}}', align: 'center', verticalAlign: 'middle' },
    })
    expect(repeaterTemplateText(repeater, 5).id).toEqual(expect.any(String))
  })
})
