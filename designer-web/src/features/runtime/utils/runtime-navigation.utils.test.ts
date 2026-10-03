import { describe, expect, it } from 'vitest'
import { designerLoginUrl, isServerRuntimePath, safeRedirectPath } from './runtime-navigation.utils'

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

  it('builds the designer login url with the return path', () => {
    expect(designerLoginUrl('/runtime/p1/s1')).toBe('/login?redirect=%2Fruntime%2Fp1%2Fs1')
  })
})
