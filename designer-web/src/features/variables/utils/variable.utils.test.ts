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
})
