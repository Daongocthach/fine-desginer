import { describe, expect, it } from 'vitest'
import {
  createRuntimeScreenPath,
  isServerRuntimePath,
  runtimeScreenPath,
  safeRedirectPath,
} from './runtime-navigation.utils'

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
    expect(isServerRuntimePath('/runtime/p1/s1')).toBe(true)
    expect(isServerRuntimePath('/runtime')).toBe(true)
    expect(isServerRuntimePath('/')).toBe(false)
    expect(isServerRuntimePath('/s1')).toBe(false)
    expect(isServerRuntimePath('/runtime-releases/p1')).toBe(false)
    expect(isServerRuntimePath('/projects')).toBe(false)
  })

  describe('runtimeScreenPath', () => {
    it('builds rootMode paths without /runtime/<projectId> prefix', () => {
      expect(runtimeScreenPath(true, 'p1')).toBe('/')
      expect(runtimeScreenPath(true, 'p1', 'screen-dashboard')).toBe('/screen-dashboard')
    })

    it('builds legacy mode paths with /runtime/<projectId> prefix', () => {
      expect(runtimeScreenPath(false, 'p1')).toBe('/runtime/p1')
      expect(runtimeScreenPath(false, 'p1', 'screen-dashboard')).toBe('/runtime/p1/screen-dashboard')
    })

    it('bound builder produces correct paths for rootMode', () => {
      const rootBuilder = createRuntimeScreenPath(true)
      expect(rootBuilder('p1')).toBe('/')
      expect(rootBuilder('p1', 'overview')).toBe('/overview')

      const legacyBuilder = createRuntimeScreenPath(false)
      expect(legacyBuilder('p1')).toBe('/runtime/p1')
      expect(legacyBuilder('p1', 'overview')).toBe('/runtime/p1/overview')
    })
  })
})
