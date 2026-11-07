import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveAgentPreferences, useAgentPreferences } from './useAgentPreferences'

describe('useAgentPreferences', () => {
  beforeEach(() => {
    const items = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('is null until saved, then shared by every mounted panel', () => {
    const first = renderHook(() => useAgentPreferences())
    expect(first.result.current).toBeNull()
    act(() => saveAgentPreferences({ model: 'cx/gpt', skills: [{ id: 'layout', enabled: false }] }))
    expect(first.result.current).toEqual({ model: 'cx/gpt', skills: [{ id: 'layout', enabled: false }] })
    // A panel opened later (another screen) reads the same saved choice.
    const second = renderHook(() => useAgentPreferences())
    expect(second.result.current).toEqual(first.result.current)
  })

  it('ignores malformed storage', () => {
    localStorage.setItem('fine-designer.agent-preferences', '{bad')
    expect(renderHook(() => useAgentPreferences()).result.current).toBeNull()
  })
})
