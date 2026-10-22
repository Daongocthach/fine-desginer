import { describe, expect, it } from 'vitest'
import { isServerRuntimePath, safeRedirectPath } from './runtime-navigation.utils'

describe('runtime navigation utils', () => {
  it('accepts same-origin paths only', () => {
    expect(safeRedirectPath('/runtime/p1/s1?lang=vi')).toBe('/runtime/p1/s1?lang=vi')
    expect(safeRedirectPath('//evil.example/x')).toBeNull()
    expect(safeRedirectPath('https://evil.example')).toBeNull()
    expect(safeRedirectPath('/\\evil.example')).toBeNull()
    expect(safeRedirectPath('')).toBeNull()
  })

  it('recognizes server-served runtime paths', () => {
    expect(isServerRuntimePath('/runtime/p1')).toBe(true)
    expect(isServerRuntimePath('/runtime-releases/p1')).toBe(false)
    expect(isServerRuntimePath('/projects')).toBe(false)
  })
})
