import { describe, expect, it } from 'vitest'
import { writeTagActionValue } from './widget-actions.utils'

describe('writeTagActionValue', () => {
  it('writes the set value', () => {
    expect(writeTagActionValue({ mode: 'set', value: 5 }, 1)).toBe(5)
    expect(writeTagActionValue({ value: 'auto' }, 'manual')).toBe('auto')
    expect(writeTagActionValue(undefined, 1)).toBeUndefined()
  })

  it('toggles booleans and 0/1 numbers', () => {
    expect(writeTagActionValue({ mode: 'toggle' }, true)).toBe(false)
    expect(writeTagActionValue({ mode: 'toggle' }, 0)).toBe(1)
    expect(writeTagActionValue({ mode: 'toggle' }, 3)).toBe(0)
    expect(writeTagActionValue({ mode: 'toggle' }, undefined)).toBe(true)
  })

  it('increments by the step, default 1', () => {
    expect(writeTagActionValue({ mode: 'increment' }, 4)).toBe(5)
    expect(writeTagActionValue({ mode: 'increment', value: -2 }, '4')).toBe(2)
    expect(writeTagActionValue({ mode: 'increment', value: 'x' }, 4)).toBeUndefined()
  })

  it('clamps increments to min/max', () => {
    expect(writeTagActionValue({ mode: 'increment', value: 5, max: 10 }, 8)).toBe(10)
    expect(writeTagActionValue({ mode: 'increment', value: -5, min: 0 }, 3)).toBe(0)
    expect(writeTagActionValue({ mode: 'increment', max: 10 }, 9)).toBe(10)
  })

  it('writes nothing when the value is already at the bound', () => {
    expect(writeTagActionValue({ mode: 'increment', max: 10 }, 10)).toBeUndefined()
    expect(writeTagActionValue({ mode: 'increment', value: -1, min: 0 }, 0)).toBeUndefined()
  })
})

describe('writeTagActionValue bit modes', () => {
  it('sets, clears and flips one bit of the current integer', () => {
    expect(writeTagActionValue({ mode: 'bit-set', bit: 2 }, 1)).toBe(5)
    expect(writeTagActionValue({ mode: 'bit-clear', bit: 0 }, 5)).toBe(4)
    expect(writeTagActionValue({ mode: 'bit-toggle', bit: 1 }, 5)).toBe(7)
    expect(writeTagActionValue({ mode: 'bit-toggle', bit: 1 }, 7)).toBe(5)
    expect(writeTagActionValue({ mode: 'bit-set', bit: 31 }, 0)).toBe(2147483648)
  })

  it('treats a non-number current value as 0', () => {
    expect(writeTagActionValue({ mode: 'bit-set', bit: 3 }, 'x')).toBe(8)
    expect(writeTagActionValue({ mode: 'bit-clear', bit: 3 }, undefined)).toBe(0)
  })

  it('writes nothing without a valid bit 0..31', () => {
    expect(writeTagActionValue({ mode: 'bit-set' }, 1)).toBeUndefined()
    expect(writeTagActionValue({ mode: 'bit-set', bit: 32 }, 1)).toBeUndefined()
    expect(writeTagActionValue({ mode: 'bit-set', bit: 1.5 }, 1)).toBeUndefined()
  })
})
