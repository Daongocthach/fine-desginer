import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { composeMasterWidgets, masterScreenIdOf, resolveScaleMode, stageScale } from './runtime-stage.utils'

const screen = { width: 1920, height: 1080 }

describe('stageScale', () => {
  it('fits, fits the width, stretches or keeps the design size', () => {
    expect(stageScale('fit', { width: 960, height: 1080 }, screen)).toEqual({ x: 0.5, y: 0.5 })
    expect(stageScale('fitWidth', { width: 960, height: 200 }, screen)).toEqual({ x: 0.5, y: 0.5 })
    expect(stageScale('stretch', { width: 960, height: 540 * 3 }, screen)).toEqual({ x: 0.5, y: 1.5 })
    expect(stageScale('none', { width: 960, height: 540 }, screen)).toEqual({ x: 1, y: 1 })
    // Not measured yet (tests, first render): design size.
    expect(stageScale('fit', { width: 0, height: 0 }, screen)).toEqual({ x: 1, y: 1 })
  })

  it('takes the URL override, then the screen setting, then fit', () => {
    expect(resolveScaleMode('none', 'stretch')).toBe('none')
    expect(resolveScaleMode(null, 'stretch')).toBe('stretch')
    expect(resolveScaleMode('bogus', undefined)).toBe('fit')
  })
})

describe('master screens', () => {
  const w = (id: string, zIndex: number): DesignerWidget => ({
    id,
    type: 'TEXT',
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    rotation: 0,
    zIndex,
    config: {},
  })

  it('draws the screen above its master', () => {
    const own = [w('a', 0), w('b', 3)]
    const composed = composeMasterWidgets(own, [w('header', 5)])
    expect(composed.map((item) => [item.id, item.zIndex])).toEqual([
      ['header', 5],
      ['a', 6],
      ['b', 9],
    ])
    expect(composeMasterWidgets(own, [])).toBe(own)
  })

  it('ignores a screen used as its own master', () => {
    expect(masterScreenIdOf({ masterScreenId: 's1' }, 's1')).toBeUndefined()
    expect(masterScreenIdOf({ masterScreenId: 's2' }, 's1')).toBe('s2')
  })
})
