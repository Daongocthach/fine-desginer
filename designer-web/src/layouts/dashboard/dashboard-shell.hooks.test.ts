import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { storage, STORAGE_KEYS } from '@/utils/storage'
import { useCommandPaletteShortcut } from './useCommandPaletteShortcut'
import { useSidebarCollapsed } from './useSidebarCollapsed'

const stored = new Map<string, string>()

vi.mock('@/utils/storage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/storage')>()
  return {
    ...actual,
    storage: {
      get: (key: string) => stored.get(key) ?? null,
      set: (key: string, value: string) => void stored.set(key, value),
      remove: (key: string) => void stored.delete(key),
    },
  }
})

function press(init: KeyboardEventInit) {
  document.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))
}

describe('useCommandPaletteShortcut', () => {
  it('opens on Ctrl+K and Cmd+K only', () => {
    const onOpen = vi.fn()
    renderHook(() => useCommandPaletteShortcut(onOpen))

    press({ key: 'k' })
    press({ key: 'k', ctrlKey: true, shiftKey: true })
    expect(onOpen).not.toHaveBeenCalled()

    press({ key: 'k', ctrlKey: true })
    press({ key: 'K', metaKey: true })
    expect(onOpen).toHaveBeenCalledTimes(2)
  })
})

describe('useSidebarCollapsed', () => {
  afterEach(() => stored.clear())

  it('remembers the collapsed state', () => {
    const first = renderHook(() => useSidebarCollapsed())
    expect(first.result.current.collapsed).toBe(false)

    act(() => first.result.current.toggle())
    expect(first.result.current.collapsed).toBe(true)
    expect(storage.get(STORAGE_KEYS.sidebarCollapsed)).toBe('1')

    const second = renderHook(() => useSidebarCollapsed())
    expect(second.result.current.collapsed).toBe(true)
  })
})
