import { useCallback, useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { repeatIntervalMs } from '../utils/event-actions.utils'
import type { PressEvent } from './useWidgetEvents'

export interface UseWidgetPressOptions {
  /** Runtime, widget enabled and it has PRESS / RELEASE / WHILE_PRESSED actions. */
  enabled: boolean
  /** WHILE_PRESSED repeats while held. */
  repeat: boolean
  /** WHILE_PRESSED interval (clamped to 100..10000 ms). */
  intervalMs?: number
  /** Runs the chain of the event; resolves when it finished. */
  run: (event: PressEvent) => Promise<unknown>
}

export interface WidgetPressHandlers {
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
}

interface ActivePress {
  pointerId: number
  timer?: ReturnType<typeof setInterval>
  cleanup: () => void
}

/**
 * PRESS / WHILE_PRESSED / RELEASE of a widget (momentary and jog buttons).
 * Safety rule: every PRESS is followed by exactly one RELEASE, on pointer up or
 * cancel, lost pointer capture, window blur, hidden page, the widget being
 * disabled, or unmount. Runs are serialized in press order, so a RELEASE write
 * never overtakes the PRESS (or a repeat) still in flight. Returns the pointer
 * handlers of the widget, or `undefined` when nothing should listen.
 */
export function useWidgetPress({ enabled, repeat, intervalMs, run }: UseWidgetPressOptions) {
  const runRef = useRef(run)
  useEffect(() => {
    runRef.current = run
  })
  const active = useRef<ActivePress | null>(null)
  const tail = useRef<Promise<unknown>>(Promise.resolve())
  const repeatPending = useRef(false)

  const enqueue = useCallback((event: PressEvent) => {
    const next = tail.current.then(() => runRef.current(event)).catch(() => undefined)
    tail.current = next
    return next
  }, [])

  const release = useCallback(() => {
    const press = active.current
    if (!press) return
    active.current = null
    if (press.timer !== undefined) clearInterval(press.timer)
    press.cleanup()
    void enqueue('RELEASE')
  }, [enqueue])

  const settings = useRef({ repeat, intervalMs })
  useEffect(() => {
    settings.current = { repeat, intervalMs }
  })

  const press = useCallback(
    (pointerId: number, target: Element | null) => {
      if (active.current) return
      const onPointerEnd = (event: PointerEvent) => {
        if (event.pointerId === pointerId) release()
      }
      const onLostCapture = (event: Event) => {
        if ((event as PointerEvent).pointerId === pointerId) release()
      }
      const onVisibility = () => {
        if (document.visibilityState === 'hidden') release()
      }
      // Capture keeps the pointer's up/cancel on the pressed element even when it leaves it.
      try {
        target?.setPointerCapture?.(pointerId)
      } catch {
        /* Not capturable (e.g. synthetic pointer): the window listeners still see the release. */
      }
      window.addEventListener('pointerup', onPointerEnd, true)
      window.addEventListener('pointercancel', onPointerEnd, true)
      window.addEventListener('blur', release)
      document.addEventListener('visibilitychange', onVisibility)
      target?.addEventListener('lostpointercapture', onLostCapture)
      const current: ActivePress = {
        pointerId,
        cleanup: () => {
          window.removeEventListener('pointerup', onPointerEnd, true)
          window.removeEventListener('pointercancel', onPointerEnd, true)
          window.removeEventListener('blur', release)
          document.removeEventListener('visibilitychange', onVisibility)
          target?.removeEventListener('lostpointercapture', onLostCapture)
        },
      }
      active.current = current
      void enqueue('PRESS')
      if (!settings.current.repeat) return
      // First repeat at once, then every interval; a tick still waiting is not queued twice.
      const tick = () => {
        if (repeatPending.current || active.current !== current) return
        repeatPending.current = true
        void enqueue('WHILE_PRESSED').finally(() => {
          repeatPending.current = false
        })
      }
      tick()
      current.timer = setInterval(tick, repeatIntervalMs(settings.current.intervalMs))
    },
    [enqueue, release],
  )

  // Disabled (or no longer at runtime) while held: release now.
  useEffect(() => {
    if (!enabled) release()
  }, [enabled, release])
  // Unmount while held: release.
  useEffect(() => release, [release])

  return useMemo<WidgetPressHandlers | undefined>(
    () =>
      enabled
        ? {
            onPointerDown: (event) => {
              // Primary button / touch / pen contact only.
              if (event.button !== 0) return
              press(event.pointerId, event.target instanceof Element ? event.target : event.currentTarget)
            },
          }
        : undefined,
    [enabled, press],
  )
}
