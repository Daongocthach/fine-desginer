import { act } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { LiveDataStatusBadge } from './LiveDataStatusBadge'

const reading = (quality = 'GOOD') => ({ value: 42, quality, timestamp: '2026-10-07T00:00:00Z', datasourceId: 'ds-1' })

describe('LiveDataStatusBadge', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('notifies onStaleChange(false) when live data is fresh', () => {
    const onStaleChange = vi.fn()
    const now = Date.now()
    renderWithProviders(
      <LiveDataStatusBadge
        values={{ t1: reading('GOOD') }}
        error={null}
        partialErrors={[]}
        fetching={false}
        updatedAt={now}
        onStaleChange={onStaleChange}
      />,
    )
    expect(onStaleChange).toHaveBeenCalledWith(false)
  })

  it('notifies onStaleChange(true) when updatedAt exceeds STALE_AFTER_MS (5s)', () => {
    const onStaleChange = vi.fn()
    const now = Date.now()
    renderWithProviders(
      <LiveDataStatusBadge
        values={{ t1: reading('GOOD') }}
        error={null}
        partialErrors={[]}
        fetching={false}
        updatedAt={now - 6_000}
        onStaleChange={onStaleChange}
      />,
    )
    expect(onStaleChange).toHaveBeenCalledWith(true)
  })

  it('transitions to stale after timer advances past 5s', () => {
    const onStaleChange = vi.fn()
    const startTime = 1_000_000
    vi.setSystemTime(startTime)

    renderWithProviders(
      <LiveDataStatusBadge
        values={{ t1: reading('GOOD') }}
        error={null}
        partialErrors={[]}
        fetching={false}
        updatedAt={startTime}
        onStaleChange={onStaleChange}
      />,
    )
    expect(onStaleChange).toHaveBeenLastCalledWith(false)

    act(() => {
      vi.advanceTimersByTime(6_000)
    })

    expect(onStaleChange).toHaveBeenLastCalledWith(true)
  })
})
