import { describe, expect, it } from 'vitest'
import { scriptGeometry, splitWidgetProps } from './script-widgets'

const box = { x: 0, y: 110, width: 290, height: 970 }

describe('scriptGeometry', () => {
  it('keeps the design geometry when a script set nothing or no geometry', () => {
    expect(scriptGeometry(undefined, box)).toBe(box)
    expect(scriptGeometry({ visible: true }, box)).toEqual(box)
  })

  it('applies finite position and size, clamping sizes to at least 1', () => {
    expect(scriptGeometry({ x: 72, width: 1848 }, box)).toEqual({ x: 72, y: 110, width: 1848, height: 970 })
    expect(scriptGeometry({ width: 0, height: -5, y: -20 }, box)).toEqual({ x: 0, y: -20, width: 1, height: 1 })
    expect(scriptGeometry({ x: Number.NaN, y: '10', width: Infinity }, box)).toEqual(box)
  })
})

describe('splitWidgetProps', () => {
  it('keeps geometry out of the widget config', () => {
    expect(splitWidgetProps({ x: 1, width: 2, url: 'http://plant.local', visible: true })).toEqual({
      text: undefined,
      visible: true,
      config: { url: 'http://plant.local' },
    })
  })
})
