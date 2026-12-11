import { afterEach, describe, expect, it, vi } from 'vitest'
import { FramePacer } from './model-3d-frame-pacer'

describe('FramePacer', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('caps frame rate to minFrameMs and pauses drawing while off-screen', () => {
    let nextId = 1
    const rafCallbacks = new Map<number, FrameRequestCallback>()
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((cb: FrameRequestCallback) => {
        const id = nextId++
        rafCallbacks.set(id, cb)
        return id
      }),
    )
    vi.stubGlobal(
      'cancelAnimationFrame',
      vi.fn((id: number) => {
        rafCallbacks.delete(id)
      }),
    )

    let observerCallback: IntersectionObserverCallback | undefined
    const observe = vi.fn()
    const disconnect = vi.fn()
    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb
      }
      observe = observe
      disconnect = disconnect
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)

    const flushFrame = (now: number) => {
      const pending = [...rafCallbacks.entries()]
      rafCallbacks.clear()
      for (const [, cb] of pending) cb(now)
    }

    const draw = vi.fn()
    const container = document.createElement('div')
    const pacer = new FramePacer(draw, container, 1000 / 30)

    expect(observe).toHaveBeenCalledWith(container)

    // First draw runs on the first rAF; duplicate requests before it flush coalesce.
    pacer.request()
    pacer.request()
    expect(rafCallbacks.size).toBe(1)
    flushFrame(100)
    expect(draw).toHaveBeenCalledTimes(1)

    // Too soon for 30 FPS (~33.3ms): defers and reschedules instead of drawing.
    pacer.request()
    flushFrame(116)
    expect(draw).toHaveBeenCalledTimes(1)
    expect(rafCallbacks.size).toBe(1)

    // Once >= minFrameMs - 1 has elapsed, it draws.
    flushFrame(134)
    expect(draw).toHaveBeenCalledTimes(2)
    expect(rafCallbacks.size).toBe(0)

    // Off-screen: requests do not schedule rAF until visible again.
    observerCallback?.([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver)
    pacer.request()
    expect(rafCallbacks.size).toBe(0)
    expect(draw).toHaveBeenCalledTimes(2)

    // Back in view: pending request flushes on the next frame.
    observerCallback?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
    expect(rafCallbacks.size).toBe(1)
    flushFrame(200)
    expect(draw).toHaveBeenCalledTimes(3)

    // Dispose cancels queued rAF and disconnects observer.
    pacer.request()
    expect(rafCallbacks.size).toBe(1)
    pacer.dispose()
    expect(rafCallbacks.size).toBe(0)
    expect(disconnect).toHaveBeenCalledTimes(1)
  })
})
