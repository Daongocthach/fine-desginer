import { act, fireEvent, render, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useWidgetPress, type UseWidgetPressOptions } from './useWidgetPress'
import type { PressEvent } from './useWidgetEvents'

function Pad(props: UseWidgetPressOptions) {
  const handlers = useWidgetPress(props)
  return (
    <div data-testid="pad" {...handlers}>
      <button type="button" onClick={() => props.run('CLICK' as PressEvent)}>
        Jog
      </button>
    </div>
  )
}

function setup(overrides: Partial<UseWidgetPressOptions> = {}) {
  const log: string[] = []
  const run = vi.fn(async (event: PressEvent) => {
    log.push(event)
  })
  const props = { enabled: true, repeat: false, run, ...overrides }
  const view = render(<Pad {...props} />)
  const button = within(view.container).getByRole('button')
  const flush = () => act(async () => {})
  return { log, run, view, button, flush, props }
}

describe('useWidgetPress', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('runs PRESS on pointer down and RELEASE once on pointer up, without blocking CLICK', async () => {
    const { log, button, flush } = setup()
    fireEvent.pointerDown(button, { pointerId: 1, button: 0 })
    fireEvent.pointerUp(button, { pointerId: 1, button: 0 })
    fireEvent.click(button)
    fireEvent.pointerUp(button, { pointerId: 1, button: 0 })
    await flush()
    // CLICK runs directly (not through the press queue); PRESS and RELEASE each ran once.
    expect(log.filter((event) => event !== 'CLICK')).toEqual(['PRESS', 'RELEASE'])
    expect(log).toContain('CLICK')
  })

  it.each([
    ['pointercancel', (el: Element) => fireEvent.pointerCancel(el, { pointerId: 1 })],
    ['window blur', () => fireEvent.blur(window)],
    [
      'hidden page',
      () => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
        fireEvent(document, new Event('visibilitychange'))
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
      },
    ],
    [
      'lost pointer capture',
      (el: Element) =>
        fireEvent(el, Object.assign(new Event('lostpointercapture', { bubbles: true }), { pointerId: 1 })),
    ],
  ])('releases on %s', async (_name, end) => {
    const { log, button, flush } = setup()
    fireEvent.pointerDown(button, { pointerId: 1, button: 0 })
    end(button)
    fireEvent.pointerUp(button, { pointerId: 1 })
    await flush()
    expect(log).toEqual(['PRESS', 'RELEASE'])
  })

  it('releases on unmount and when disabled while held', async () => {
    const first = setup()
    fireEvent.pointerDown(first.button, { pointerId: 1, button: 0 })
    first.view.unmount()
    await first.flush()
    expect(first.log).toEqual(['PRESS', 'RELEASE'])

    const second = setup()
    fireEvent.pointerDown(second.button, { pointerId: 2, button: 0 })
    second.view.rerender(<Pad {...second.props} enabled={false} />)
    await second.flush()
    expect(second.log).toEqual(['PRESS', 'RELEASE'])
  })

  it('ignores secondary buttons and does nothing when disabled', async () => {
    const { log, button, flush } = setup()
    fireEvent.pointerDown(button, { pointerId: 1, button: 2 })
    fireEvent.pointerUp(button, { pointerId: 1, button: 2 })
    await flush()
    expect(log).toEqual([])
    const off = setup({ enabled: false })
    fireEvent.pointerDown(off.button, { pointerId: 1, button: 0 })
    await off.flush()
    expect(off.log).toEqual([])
  })

  it('repeats WHILE_PRESSED at once and every interval until released', async () => {
    const { log, button, flush } = setup({ repeat: true, intervalMs: 200 })
    fireEvent.pointerDown(button, { pointerId: 1, button: 0 })
    await flush()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(450)
    })
    fireEvent.pointerUp(button, { pointerId: 1 })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(log).toEqual(['PRESS', 'WHILE_PRESSED', 'WHILE_PRESSED', 'WHILE_PRESSED', 'RELEASE'])
  })

  it('runs RELEASE only after a slow PRESS finished', async () => {
    const log: string[] = []
    let finishPress = () => {}
    const run = vi.fn((event: PressEvent) => {
      log.push(`start ${event}`)
      if (event !== 'PRESS') return Promise.resolve()
      return new Promise<void>((resolve) => {
        finishPress = () => {
          log.push('end PRESS')
          resolve()
        }
      })
    })
    const view = render(<Pad enabled repeat={false} run={run} />)
    const button = view.getByRole('button')
    fireEvent.pointerDown(button, { pointerId: 1, button: 0 })
    fireEvent.pointerUp(button, { pointerId: 1 })
    await act(async () => {})
    expect(log).toEqual(['start PRESS'])
    await act(async () => finishPress())
    expect(log).toEqual(['start PRESS', 'end PRESS', 'start RELEASE'])
  })
})
