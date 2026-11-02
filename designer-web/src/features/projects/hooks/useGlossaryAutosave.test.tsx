import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useGlossaryAutosave } from './useGlossaryAutosave'
import type { ProjectGlossaryTerm } from '../types'

const { mutateAsync } = vi.hoisted(() => ({ mutateAsync: vi.fn() }))
vi.mock('./useProjectLocalization', () => ({ usePutProjectGlossary: () => ({ mutateAsync }) }))
const initial = [{ key: 'hello', texts: { vi: 'Xin chào' } }]
const changed = [{ key: 'hello', texts: { vi: 'Chào' } }]

function setup() {
  return renderHook(
    ({ terms, enabled }: { terms: ProjectGlossaryTerm[]; enabled: boolean }) =>
      useGlossaryAutosave('project', terms, JSON.stringify(initial), enabled),
    { initialProps: { terms: initial, enabled: true } },
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  mutateAsync.mockReset().mockResolvedValue(changed)
})
afterEach(() => vi.useRealTimers())

describe('useGlossaryAutosave', () => {
  it('debounces edits and flushes the latest text when leaving a cell', async () => {
    const { result, rerender } = setup()
    rerender({ terms: changed, enabled: true })
    expect(mutateAsync).not.toHaveBeenCalled()
    act(() => result.current.flush())
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(mutateAsync).toHaveBeenCalledExactlyOnceWith(changed)
    expect(result.current.dirty).toBe(false)
    expect(result.current.saving).toBe(false)
  })

  it('serializes requests and keeps edits made while saving', async () => {
    let finish!: (terms: ProjectGlossaryTerm[]) => void
    mutateAsync.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        }),
    )
    const { result, rerender } = setup()
    rerender({ terms: changed, enabled: true })
    await act(() => vi.advanceTimersByTimeAsync(600))
    const latest = [{ key: 'hello', texts: { vi: 'Chào bạn' } }]
    rerender({ terms: latest, enabled: true })
    await act(() => vi.advanceTimersByTimeAsync(600))
    expect(mutateAsync).toHaveBeenCalledTimes(1)
    await act(async () => finish(changed))
    expect(result.current.dirty).toBe(true)
    await act(() => vi.advanceTimersByTimeAsync(600))
    expect(mutateAsync).toHaveBeenLastCalledWith(latest)
    expect(result.current.dirty).toBe(false)
  })

  it('preserves failed edits and allows retry without a retry loop', async () => {
    const error = new Error('offline')
    mutateAsync.mockRejectedValueOnce(error)
    const { result, rerender } = setup()
    rerender({ terms: changed, enabled: true })
    await act(() => vi.advanceTimersByTimeAsync(600))
    expect(result.current.error).toBe(error)
    expect(result.current.dirty).toBe(true)
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(mutateAsync).toHaveBeenCalledTimes(1)
    act(() => result.current.retry())
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(result.current.dirty).toBe(false)
    expect(result.current.error).toBeNull()
  })

  it('does not save invalid or read-only edits', async () => {
    const { rerender } = setup()
    rerender({ terms: changed, enabled: false })
    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(mutateAsync).not.toHaveBeenCalled()
  })
})
