import { useCallback, useEffect, useRef, useState } from 'react'
import type { TagValueState } from '@/features/tags/types'

/** How long a written value is shown before falling back to the tag reading if no new reading arrives. */
export const WRITE_SETTLE_MS = 3000

interface PendingWrite {
  value: unknown
  phase: 'writing' | 'settling'
  /** Tag reading when the write started; a different reading ends `settling`. */
  baseline?: TagValueState
}

function sameReading(a: TagValueState | undefined, b: TagValueState | undefined) {
  return Boolean(a) === Boolean(b) && Object.is(a?.value, b?.value) && a?.timestamp === b?.timestamp
}

export interface WidgetWriteState {
  /** True while a written value is shown instead of the tag reading. */
  pending: boolean
  /** The value shown while `pending`. */
  pendingValue: unknown
  /** True until the writer answers. */
  writing: boolean
  /** Shows `value` at once, runs `write` and keeps or drops the value by its result. */
  run: (value: unknown, write: () => Promise<boolean>) => Promise<boolean>
}

/**
 * Optimistic value of a control while its tag write runs. During `writing`
 * the new value is shown; after a successful write it stays (`settling`) until
 * the tag reading changes or `WRITE_SETTLE_MS` passes; a failed write drops it
 * at once, so the control shows the tag value again.
 */
export function useWidgetWrite(reading: TagValueState | undefined): WidgetWriteState {
  const [pending, setPending] = useState<PendingWrite | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const lastWrite = useRef(0)
  const mounted = useRef(true)
  const readingRef = useRef(reading)

  useEffect(() => {
    readingRef.current = reading
  }, [reading])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      clearTimeout(timer.current)
    }
  }, [])

  const run = useCallback(async (value: unknown, write: () => Promise<boolean>) => {
    const id = ++lastWrite.current
    clearTimeout(timer.current)
    setPending({ value, phase: 'writing', baseline: readingRef.current })
    const ok = await write()
    // A newer write owns the pending value now.
    if (!mounted.current || id !== lastWrite.current) return ok
    if (!ok) {
      setPending(null)
      return false
    }
    setPending((current) => (current ? { ...current, phase: 'settling' } : current))
    timer.current = setTimeout(() => {
      if (id === lastWrite.current) setPending(null)
    }, WRITE_SETTLE_MS)
    return true
  }, [])

  // A new reading after a successful write is the real value: stop showing the written one.
  const settled = pending?.phase === 'settling' && !sameReading(pending.baseline, reading)
  const active = pending !== null && !settled
  return {
    pending: active,
    pendingValue: active ? pending.value : undefined,
    writing: pending?.phase === 'writing',
    run,
  }
}
