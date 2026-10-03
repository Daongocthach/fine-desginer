import { act, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/api/api-error'
import { renderHookWithProviders } from '@/test/render'
import * as services from '../services'
import type { TagValuesSocketStatus, TagValuesSubscriptionHandlers } from '../services'
import { applyTagValueDelta } from '../utils/tag-values.utils'
import { useTagValues } from './useTagValues'

const socket = vi.hoisted(() => {
  const state = {
    status: 'idle' as TagValuesSocketStatus,
    listeners: new Set<() => void>(),
    handlers: [] as TagValuesSubscriptionHandlers[],
    unsubscribe: vi.fn(),
  }
  return {
    state,
    setStatus(status: TagValuesSocketStatus) {
      state.status = status
      for (const listener of state.listeners) listener()
    },
    api: {
      onStatus: (listener: () => void) => {
        state.listeners.add(listener)
        return () => state.listeners.delete(listener)
      },
      getStatus: () => state.status,
      subscribe: vi.fn((_request: unknown, handlers: TagValuesSubscriptionHandlers) => {
        state.handlers.push(handlers)
        return state.unsubscribe
      }),
    },
  }
})

vi.mock('../services', () => ({ readTagValues: vi.fn(), tagValuesSocket: socket.api }))

const reading = (value: number) => ({
  value,
  quality: 'Good',
  timestamp: '2026-10-01T00:00:00.000Z',
  datasourceId: 'd1',
})
const tagIds = ['t1', 't2']

function render() {
  return renderHookWithProviders(() => useTagValues('p1', { mode: 'live', consumer: 'runtime', tagIds }))
}

describe('useTagValues', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    socket.state.handlers = []
    socket.state.status = 'open'
    vi.mocked(services.readTagValues).mockResolvedValue({
      values: { t1: reading(1) },
      errors: [],
      mode: 'live',
      timestamp: 'http',
    })
  })

  afterEach(() => vi.useRealTimers())

  it('shows pushed snapshots and changes without polling', async () => {
    const { result } = render()
    expect(socket.api.subscribe).toHaveBeenCalledWith(
      { projectId: 'p1', tagIds, mode: 'live', consumer: 'runtime' },
      expect.any(Object),
    )
    const [handlers] = socket.state.handlers

    act(() =>
      handlers.onSnapshot({ values: { t1: reading(1), t2: reading(2) }, errors: [], mode: 'live', timestamp: 'a' }),
    )
    await waitFor(() => expect(result.current.data?.values.t2.value).toBe(2))
    act(() => handlers.onDelta({ values: { t1: reading(9) }, timestamp: 'b' }))

    await waitFor(() => expect(result.current.data?.values.t1.value).toBe(9))
    expect(result.current.data?.values.t2.value).toBe(2)
    expect(services.readTagValues).not.toHaveBeenCalled()
  })

  it('polls over HTTP while the socket is unavailable', async () => {
    socket.state.status = 'unavailable'
    const { result } = render()

    await waitFor(() => expect(result.current.data?.timestamp).toBe('http'))
    expect(services.readTagValues).toHaveBeenCalledWith('p1', tagIds, 'live', 'runtime', expect.any(AbortSignal))
    // Still subscribed, so pushing resumes once the socket reconnects.
    expect(socket.api.subscribe).toHaveBeenCalled()
  })

  it('polls when the server refuses the subscription', async () => {
    const { result } = render()
    act(() => socket.state.handlers[0].onError({ code: 'FORBIDDEN', message: 'no' }))

    await waitFor(() => expect(result.current.data?.timestamp).toBe('http'))
    expect(socket.state.unsubscribe).toHaveBeenCalled()
  })

  it('stops polling once the socket is open again', async () => {
    socket.state.status = 'unavailable'
    render()
    await waitFor(() => expect(services.readTagValues).toHaveBeenCalledTimes(1))

    act(() => socket.setStatus('open'))
    await new Promise((resolve) => setTimeout(resolve, 2_100))

    expect(services.readTagValues).toHaveBeenCalledTimes(1)
  })

  it('backs off repeated failures and resumes normal polling after success', async () => {
    vi.useFakeTimers()
    socket.state.status = 'unavailable'
    vi.mocked(services.readTagValues)
      .mockRejectedValueOnce(new ApiError('offline'))
      .mockRejectedValueOnce(new ApiError('offline'))
    render()
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(services.readTagValues).toHaveBeenCalledTimes(1)
    await act(() => vi.advanceTimersByTimeAsync(3999))
    expect(services.readTagValues).toHaveBeenCalledTimes(1)
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(services.readTagValues).toHaveBeenCalledTimes(2)
    await act(() => vi.advanceTimersByTimeAsync(8000))
    expect(services.readTagValues).toHaveBeenCalledTimes(3)
    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(services.readTagValues).toHaveBeenCalledTimes(4)
  })

  it.each([undefined, 90_000])('respects rate-limit cooldown %s', async (retryAfterMs) => {
    vi.useFakeTimers()
    socket.state.status = 'unavailable'
    vi.mocked(services.readTagValues).mockRejectedValueOnce(new ApiError('limited', { status: 429, retryAfterMs }))
    render()
    await act(() => vi.advanceTimersByTimeAsync(0))
    const delay = retryAfterMs ?? 60_000
    await act(() => vi.advanceTimersByTimeAsync(delay - 1))
    expect(services.readTagValues).toHaveBeenCalledTimes(1)
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(services.readTagValues).toHaveBeenCalledTimes(2)
  })

  it.each([400, 401, 403, 404, 422])('stops polling for HTTP %s', async (status) => {
    vi.useFakeTimers()
    socket.state.status = 'unavailable'
    vi.mocked(services.readTagValues).mockRejectedValue(new ApiError('rejected', { status }))
    render()
    await act(() => vi.advanceTimersByTimeAsync(180_000))
    expect(services.readTagValues).toHaveBeenCalledTimes(1)
  })

  it('cancels a cooldown refetch when the socket recovers', async () => {
    vi.useFakeTimers()
    socket.state.status = 'unavailable'
    vi.mocked(services.readTagValues).mockRejectedValueOnce(new ApiError('limited', { status: 429 }))
    const { result } = render()
    await act(() => vi.advanceTimersByTimeAsync(1))
    act(() => {
      void result.current.refetch()
    })
    act(() => socket.setStatus('open'))
    await act(() => vi.advanceTimersByTimeAsync(120_000))
    expect(services.readTagValues).toHaveBeenCalledTimes(1)
  })

  it('does not subscribe without tags', () => {
    renderHookWithProviders(() => useTagValues('p1', { mode: 'live', tagIds: [] }))
    expect(socket.api.subscribe).not.toHaveBeenCalled()
  })

  it('keeps the subscription when only the tag array identity changes', () => {
    const { rerender } = renderHookWithProviders(() =>
      // A new array on every render, as callers get after moving or restyling a widget.
      useTagValues('p1', { mode: 'live', tagIds: [...tagIds] }),
    )
    rerender()
    rerender()

    expect(socket.api.subscribe).toHaveBeenCalledTimes(1)
    expect(socket.state.unsubscribe).not.toHaveBeenCalled()
  })

  it('resubscribes with the new tags when the tag set changes', () => {
    let current = tagIds
    const { rerender } = renderHookWithProviders(() => useTagValues('p1', { mode: 'live', tagIds: current }))
    current = ['t1', 't3']
    rerender()

    expect(socket.state.unsubscribe).toHaveBeenCalledTimes(1)
    expect(socket.api.subscribe).toHaveBeenCalledTimes(2)
    expect(socket.api.subscribe).toHaveBeenLastCalledWith(
      expect.objectContaining({ tagIds: ['t1', 't3'] }),
      expect.any(Object),
    )
  })

  it('neither subscribes nor polls while the page is hidden, and resumes when shown', async () => {
    socket.state.status = 'unavailable'
    const setVisibility = (state: DocumentVisibilityState) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: state })
      document.dispatchEvent(new Event('visibilitychange'))
    }
    setVisibility('hidden')
    try {
      const { result } = render()
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(socket.api.subscribe).not.toHaveBeenCalled()
      expect(services.readTagValues).not.toHaveBeenCalled()

      act(() => setVisibility('visible'))
      await waitFor(() => expect(result.current.data?.timestamp).toBe('http'))
      expect(socket.api.subscribe).toHaveBeenCalledTimes(1)

      act(() => setVisibility('hidden'))
      expect(socket.state.unsubscribe).toHaveBeenCalledTimes(1)
      const calls = vi.mocked(services.readTagValues).mock.calls.length
      await new Promise((resolve) => setTimeout(resolve, 2_100))
      expect(services.readTagValues).toHaveBeenCalledTimes(calls)
    } finally {
      setVisibility('visible')
    }
  })

  it('does nothing while disabled', async () => {
    socket.state.status = 'unavailable'
    renderHookWithProviders(() => useTagValues('p1', { mode: 'live', enabled: false, tagIds }))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(socket.api.subscribe).not.toHaveBeenCalled()
    expect(services.readTagValues).not.toHaveBeenCalled()
  })
})

describe('applyTagValueDelta', () => {
  const current = {
    values: { t1: reading(1) },
    errors: [{ datasourceId: 'd1', message: 'x' }],
    mode: 'live' as const,
    timestamp: 'a',
  }

  it('keeps the values object for a heartbeat', () => {
    const next = applyTagValueDelta(current, { values: {}, timestamp: 'b' })
    expect(next.values).toBe(current.values)
    expect(next.timestamp).toBe('b')
    expect(next.errors).toBe(current.errors)
  })

  it('merges changed values and replaces errors when present', () => {
    const next = applyTagValueDelta(current, { values: { t2: reading(2) }, timestamp: 'b', errors: [] })
    expect(next.values).toEqual({ t1: reading(1), t2: reading(2) })
    expect(next.errors).toEqual([])
  })
})
