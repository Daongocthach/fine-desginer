import { describe, expect, it } from 'vitest'
import { hasMockSwing, readMock, swingValue, withMockValues } from './model-3d-mock.utils'

describe('readMock', () => {
  it('keeps valid sample motion and drops the rest', () => {
    expect(
      readMock({ spin: 90, angle: { min: 0, max: 45, period: 4 }, move: { min: 0, max: 0, period: 2 }, blink: 'yes' }),
    ).toEqual({ spin: 90, angle: { min: 0, max: 45, period: 4 } })
    expect(readMock({ spin: 0 })).toBeUndefined()
    expect(readMock('spin')).toBeUndefined()
  })

  it('clamps speeds and periods', () => {
    expect(readMock({ spin: 99999, move: { min: 0, max: 20, period: 0.01 }, blink: true })).toEqual({
      spin: 3600,
      move: { min: 0, max: 20, period: 0.2 },
      blink: true,
    })
  })
})

describe('swingValue', () => {
  it('starts at min, reaches max at half the period and comes back', () => {
    const swing = { min: 10, max: 30, period: 4 }
    expect(swingValue(swing, 0)).toBeCloseTo(10)
    expect(swingValue(swing, 1)).toBeCloseTo(20)
    expect(swingValue(swing, 2)).toBeCloseTo(30)
    expect(swingValue(swing, 4)).toBeCloseTo(10)
  })
})

describe('withMockValues', () => {
  const parts = {
    '0': { mock: { spin: 180 } },
    '1': { mock: { move: { min: 0, max: 50, period: 2 }, blink: true } },
    '2': { color: '#ff0000' },
  }

  it('fills sample values under the bound ones', () => {
    const values = withMockValues(parts, { '0': { spin: 30, color: '#00ff00' }, '1': { move: undefined } }, 1)
    expect(values['0']).toEqual({ spin: 30, color: '#00ff00' })
    expect(values['1']).toEqual({ move: 50, blink: true })
    expect(values['2']).toBeUndefined()
  })

  it('returns the bound values unchanged without sample motion', () => {
    const bound = { '2': { angle: 10 } }
    expect(withMockValues({ '2': { color: '#ff0000' } }, bound, 1)).toBe(bound)
    expect(hasMockSwing(parts)).toBe(true)
    expect(hasMockSwing({ '0': { mock: { spin: 1 } } })).toBe(false)
  })
})
