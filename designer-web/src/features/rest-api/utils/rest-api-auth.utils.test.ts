import { describe, expect, it } from 'vitest'
import { authFromConfig, authToConfig, createSaveRow, saveRowsToConfig, tokenPreview } from './rest-api-auth.utils'

describe('auth config', () => {
  it('reads anything but a bearer config as no auth', () => {
    expect(authFromConfig(undefined)).toEqual({ type: 'none' })
    expect(authFromConfig('bearer')).toEqual({ type: 'none' })
    expect(authFromConfig({ type: 'basic', variable: 'x' })).toEqual({ type: 'none' })
  })

  it('drops the names of a none auth and the blank names of a bearer auth', () => {
    expect(authToConfig({ type: 'none', variable: 'x' })).toEqual({ type: 'none' })
    expect(authToConfig({ type: 'bearer', variable: '  ', loginFunction: 'login' })).toEqual({
      type: 'bearer',
      loginFunction: 'login',
    })
  })
})

describe('save lines', () => {
  it('keeps only complete lines, trimmed, and at most ten', () => {
    const rows = Array.from({ length: 12 }, (_, index) => createSaveRow(`p${index}`, 'v'))
    expect(saveRowsToConfig(rows)).toHaveLength(10)
    expect(saveRowsToConfig([createSaveRow(' a ', ' b '), createSaveRow('a', '')])).toEqual([
      { path: 'a', variable: 'b' },
    ])
  })
})

describe('token preview', () => {
  it('shows the first eight characters, and nothing for an empty value', () => {
    expect(tokenPreview('abcdefghijkl')).toBe('abcdefgh…')
    expect(tokenPreview('  ')).toBeNull()
    expect(tokenPreview(null)).toBeNull()
    expect(tokenPreview(undefined)).toBeNull()
  })
})
