import { useCallback, useRef } from 'react'
import type { TypedKeyValue } from './useWidgetEvents'

/**
 * The value a widget's control committed during the current key press. The control's own keydown
 * handler commits first (child handlers run before the frame's), then the frame takes this value
 * and passes it to the KEY dispatch, which waits for the save.
 */
export function usePendingKeyCommit() {
  const pending = useRef<TypedKeyValue | null>(null)
  /** Wraps a commit so its value and save are kept for the next key press. */
  const track = useCallback(
    <T>(commit: (value: unknown) => Promise<T>) =>
      (value: unknown): Promise<T> => {
        const saved = commit(value)
        pending.current = { value, saved }
        return saved
      },
    [],
  )
  /** Forgets a commit left over from an earlier event (run before the control's keydown). */
  const clear = useCallback(() => {
    pending.current = null
  }, [])
  /** Returns the commit of this key press (once). */
  const take = useCallback((): TypedKeyValue | undefined => {
    const typed = pending.current ?? undefined
    pending.current = null
    return typed
  }, [])
  return { track, clear, take }
}
