import { describe, expect, it } from 'vitest'
import { liveValueJson, roundDecimals } from './tag-values.utils'

describe('live value rounding', () => {
  it('keeps at most 2 decimals by default without padding zeros', () => {
    expect(roundDecimals(12.3456)).toBe(12.35)
    expect(roundDecimals(-12.3449)).toBe(-12.34)
    expect(roundDecimals(12.5)).toBe(12.5)
    expect(roundDecimals(0.1 + 0.2)).toBe(0.3)
    expect(roundDecimals(42)).toBe(42)
  })

  it('never returns -0 and leaves non-finite numbers alone', () => {
    expect(Object.is(roundDecimals(-0.001), 0)).toBe(true)
    expect(roundDecimals(Number.NaN)).toBeNaN()
    expect(roundDecimals(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY)
  })

  it('accepts another count of decimals', () => {
    expect(roundDecimals(1.23456789, 6)).toBe(1.234568)
    expect(roundDecimals(1.6, 0)).toBe(2)
  })

  it('rounds every number of a JSON value', () => {
    expect(liveValueJson({ a: 1.005e1, b: [0.125, -0.001, 'x'], c: null })).toBe(
      '{"a":10.05,"b":[0.13,0,"x"],"c":null}',
    )
    expect(liveValueJson(7.891)).toBe('7.89')
  })
})
