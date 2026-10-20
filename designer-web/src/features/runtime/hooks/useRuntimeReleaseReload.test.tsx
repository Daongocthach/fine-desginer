import { StrictMode } from 'react'
import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useRuntimeReleaseReload } from './useRuntimeReleaseReload'

describe('useRuntimeReleaseReload', () => {
  it('keeps the current page until its release changes and reloads only once', () => {
    const reload = vi.fn()
    const { rerender } = renderHook(({ outdated }) => useRuntimeReleaseReload(outdated, reload), {
      initialProps: { outdated: false },
    })
    expect(reload).not.toHaveBeenCalled()
    rerender({ outdated: true })
    expect(reload).toHaveBeenCalledTimes(1)
    rerender({ outdated: false })
    rerender({ outdated: true })
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('does not duplicate reloads under StrictMode', () => {
    const reload = vi.fn()
    renderHook(() => useRuntimeReleaseReload(true, reload), { wrapper: StrictMode })
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
