import { act } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { EventHandler } from '@/features/event-handlers/types'
import { ScreenEventRunner } from './HandlerEventRunner'

const handler = (event: string, action: string, extra: Partial<EventHandler> = {}): EventHandler => ({
  id: `${event}-${action}`,
  screenId: 'screen-a',
  event,
  action,
  ...extra,
})

afterEach(() => vi.useRealTimers())

describe('ScreenEventRunner', () => {
  it('TIMER 1000 ms runs about 5 times in 5 s and stops when the screen changes', async () => {
    vi.useFakeTimers()
    const onClosePopup = vi.fn()
    const handlers = [handler('TIMER', 'CLOSE_POPUP', { config: { intervalMs: 1000 } })]
    const { unmount } = renderWithProviders(
      <ScreenEventRunner key="screen-a" handlers={handlers} screenName="A" onClosePopup={onClosePopup} />,
    )
    await act(async () => vi.advanceTimersByTimeAsync(5000))
    expect(onClosePopup.mock.calls.length).toBeGreaterThanOrEqual(4)
    expect(onClosePopup.mock.calls.length).toBeLessThanOrEqual(5)
    const count = onClosePopup.mock.calls.length
    // Screen B: the runner of A is unmounted.
    unmount()
    await act(async () => vi.advanceTimersByTimeAsync(5000))
    expect(onClosePopup).toHaveBeenCalledTimes(count)
  })

  it('pauses the timer while the tab is hidden', async () => {
    vi.useFakeTimers()
    const onClosePopup = vi.fn()
    renderWithProviders(
      <ScreenEventRunner
        handlers={[handler('TIMER', 'CLOSE_POPUP', { config: { intervalMs: 1000 } })]}
        screenName="A"
        onClosePopup={onClosePopup}
      />,
    )
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await act(async () => vi.advanceTimersByTimeAsync(3000))
    expect(onClosePopup).not.toHaveBeenCalled()
    visibility.mockReturnValue('visible')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await act(async () => vi.advanceTimersByTimeAsync(1000))
    expect(onClosePopup).toHaveBeenCalledTimes(1)
  })

  it('runs SCREEN_OPEN on show and SCREEN_CLOSE when leaving', async () => {
    const onNavigate = vi.fn()
    const onOpenPopup = vi.fn()
    const { unmount } = renderWithProviders(
      <ScreenEventRunner
        handlers={[
          handler('SCREEN_OPEN', 'OPEN_POPUP', { target: 'popup-1' }),
          handler('SCREEN_CLOSE', 'NAVIGATE_SCREEN', { target: 'screen-b' }),
        ]}
        screenName="A"
        onNavigate={onNavigate}
        onOpenPopup={onOpenPopup}
      />,
    )
    await vi.waitFor(() => expect(onOpenPopup).toHaveBeenCalledWith('popup-1'))
    expect(onNavigate).not.toHaveBeenCalled()
    unmount()
    await vi.waitFor(() => expect(onNavigate).toHaveBeenCalledWith('screen-b'))
  })
})
