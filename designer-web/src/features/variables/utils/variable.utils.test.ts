import { describe, expect, it } from 'vitest'
import { formatVariableValue, isVariableDataType, variableNameError } from './variable.utils'

describe('variable utils', () => {
  it('validates names like the server', () => {
    expect(variableNameError('weather')).toBeNull()
    expect(variableNameError('Line1.speed')).toBeNull()
    expect(variableNameError('nhiệtĐộ')).toBeNull()
    expect(variableNameError('  ')).toBe('required')
    expect(variableNameError('1abc')).toBe('invalid')
    expect(variableNameError('a b')).toBe('invalid')
    expect(variableNameError('a'.repeat(151))).toBe('tooLong')
  })

  it('knows the data types', () => {
    expect(isVariableDataType('JSON')).toBe(true)
    expect(isVariableDataType('FLOAT')).toBe(false)
  })

  it('formats values on one line', () => {
    expect(formatVariableValue(null)).toBe('null')
    expect(formatVariableValue(undefined)).toBe('null')
    expect(formatVariableValue(12.5)).toBe('12.5')
    expect(formatVariableValue(true)).toBe('true')
    expect(formatVariableValue('abc')).toBe('"abc"')
    expect(formatVariableValue({ a: [1, 2] })).toBe('{"a":[1,2]}')
    expect(formatVariableValue('x'.repeat(100), 10)).toHaveLength(10)
  })

  it('shows numbers with at most 2 decimals, also inside JSON, and leaves text alone', () => {
    expect(formatVariableValue(23.456789)).toBe('23.46')
    expect(formatVariableValue(0.1 + 0.2)).toBe('0.3')
    expect(formatVariableValue(-0.004)).toBe('0')
    expect(formatVariableValue(1500)).toBe('1500')
    expect(formatVariableValue({ temp: 31.987, history: [1.234, 2] })).toBe('{"temp":31.99,"history":[1.23,2]}')
    expect(formatVariableValue('23.456789')).toBe('"23.456789"')
  })
})
