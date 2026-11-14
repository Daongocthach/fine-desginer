import { describe, expect, it } from 'vitest'
import {
  dateLimit,
  extendedInputType,
  isDateInputType,
  multilineRows,
  nativeDateType,
  withinDateLimits,
} from './input-extended.utils'

describe('input-extended.utils', () => {
  it('recognises the extended input types only', () => {
    expect(extendedInputType({ inputType: 'multiline' })).toBe('multiline')
    expect(extendedInputType({ inputType: 'search' })).toBe('search')
    expect(extendedInputType({ inputType: 'text' })).toBeNull()
    expect(extendedInputType({ inputType: 'number' })).toBeNull()
    expect(extendedInputType({})).toBeNull()
  })

  it('maps the date types to native input types', () => {
    expect(isDateInputType('time')).toBe(true)
    expect(isDateInputType('search')).toBe(false)
    expect(nativeDateType('datetime')).toBe('datetime-local')
    expect(nativeDateType('month')).toBe('month')
  })

  it('clamps the row count', () => {
    expect(multilineRows({})).toBe(3)
    expect(multilineRows({ rows: 0 })).toBe(1)
    expect(multilineRows({ rows: 5.7 })).toBe(5)
    expect(multilineRows({ rows: 999 })).toBe(30)
  })

  it('checks ISO values against optional limits', () => {
    expect(dateLimit({ min: '  ' }, 'min')).toBeUndefined()
    expect(withinDateLimits('2026-05-10', { min: '2026-05-01', max: '2026-05-31' })).toBe(true)
    expect(withinDateLimits('2026-04-30', { min: '2026-05-01' })).toBe(false)
    expect(withinDateLimits('2026-06-01', { max: '2026-05-31' })).toBe(false)
    expect(withinDateLimits('', { min: '2026-05-01' })).toBe(true)
    expect(withinDateLimits('2026-01-01', {})).toBe(true)
  })
})
