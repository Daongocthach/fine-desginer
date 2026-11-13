import { describe, expect, it } from 'vitest'
import { isModelAvailable } from './agent-model.utils'

describe('isModelAvailable', () => {
  const models = [{ id: 'provider/a' }, { id: 'provider/b' }]

  it('accepts automatic and listed models', () => {
    expect(isModelAvailable('', models)).toBe(true)
    expect(isModelAvailable('provider/b', models)).toBe(true)
  })

  it('rejects a saved model the gateway no longer lists', () => {
    expect(isModelAvailable('claude-opus-5.5', models)).toBe(false)
  })

  it('keeps the saved model while the list is unknown', () => {
    expect(isModelAvailable('claude-opus-5.5', undefined)).toBe(true)
    expect(isModelAvailable('claude-opus-5.5', [])).toBe(true)
  })
})
