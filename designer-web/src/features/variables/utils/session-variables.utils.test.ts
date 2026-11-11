import { describe, expect, it } from 'vitest'
import {
  coerceSessionValue,
  mergeSessionValues,
  sessionInitialValue,
  sessionNameKey,
  type SessionVariable,
} from './session-variables.utils'

const variables: SessionVariable[] = [
  { id: 'v-mode', name: 'view_mode', dataType: 'NUMBER' },
  { id: 'v-page', name: 'Page', dataType: 'STRING' },
]

describe('session variable utils', () => {
  it('compares names case-insensitively, like the server', () => {
    expect(sessionNameKey(' View_Mode ')).toBe(sessionNameKey('view_mode'))
  })

  it('converts values to the variable type and resets on null', () => {
    expect(coerceSessionValue('NUMBER', '2')).toBe(2)
    expect(coerceSessionValue('NUMBER', null)).toBeNull()
    expect(coerceSessionValue('BOOLEAN', 1)).toBe(true)
    expect(coerceSessionValue('STRING', 3)).toBe('3')
    expect(coerceSessionValue('JSON', { a: [1] })).toEqual({ a: [1] })
  })

  it('rejects values that do not fit the type', () => {
    expect(() => coerceSessionValue('NUMBER', 'abc')).toThrow()
    expect(() => coerceSessionValue('NUMBER', '')).toThrow()
    expect(() => coerceSessionValue('BOOLEAN', 'maybe')).toThrow()
    expect(() => coerceSessionValue('STRING', { a: 1 })).toThrow()
    expect(() => coerceSessionValue('NUMBER', undefined)).toThrow()
  })

  it('starts each type at its empty value', () => {
    expect(sessionInitialValue('BOOLEAN')).toBe(false)
    expect(sessionInitialValue('NUMBER')).toBe(0)
    expect(sessionInitialValue('STRING')).toBe('')
    expect(sessionInitialValue('JSON')).toBeNull()
  })

  it('merges client values into the server snapshot with the empty value before the first write', () => {
    const server = {
      'tag-1': { value: 7, quality: 'Good', timestamp: 't', datasourceId: 'ds' },
    }
    const merged = mergeSessionValues(
      server,
      variables,
      {
        'v-mode': { value: 2, timestamp: 'written' },
      },
      () => 'now',
    )
    expect(merged['tag-1']).toBe(server['tag-1'])
    expect(merged['v-mode']).toEqual({ value: 2, quality: 'GOOD', timestamp: 'written', datasourceId: '' })
    expect(merged['v-page']).toEqual({ value: '', quality: 'GOOD', timestamp: 'now', datasourceId: '' })
  })

  it('returns the snapshot itself when there are no session variables', () => {
    const server = {}
    expect(mergeSessionValues(server, [], {})).toBe(server)
  })
})
