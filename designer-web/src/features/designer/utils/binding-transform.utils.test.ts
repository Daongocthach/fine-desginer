import { describe, expect, it } from 'vitest'
import { applyTransform } from '@/features/widgets/utils/binding-values.utils'
import { colorRulePreset, rangeConversion } from './binding-transform.utils'

describe('guided range conversion', () => {
  it('maps both endpoints and offsets using the runtime transform', () => {
    const transform = rangeConversion(4, 20, 0, 100)!
    expect(applyTransform(4, { transform })).toBe(0)
    expect(applyTransform(12, { transform })).toBe(50)
    expect(applyTransform(20, { transform })).toBe(100)
  })
  it('rejects degenerate or nonfinite ranges and supports reversed ranges', () => {
    expect(rangeConversion(0, 0, 0, 100)).toBeNull()
    expect(rangeConversion(0, Infinity, 0, 100)).toBeNull()
    const transform = rangeConversion(0, 100, 100, 0)!
    expect(applyTransform(25, { transform })).toBe(75)
  })
  it('matches both Boolean and 0/1 tags with the On/Off preset', () => {
    const transform = colorRulePreset('boolean')
    expect(applyTransform(true, { transform })).toBe('#22c55e')
    expect(applyTransform(1, { transform })).toBe('#22c55e')
    expect(applyTransform(0, { transform })).toBe('#ef4444')
  })
})
