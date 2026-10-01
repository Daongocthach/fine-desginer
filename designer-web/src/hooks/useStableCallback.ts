import { useCallback, useLayoutEffect, useRef } from 'react'

/**
 * A function with a stable identity that always runs the latest `callback`.
 * Use it for event handlers passed to memoized children or effects that should
 * not re-run when the handler's dependencies change. Do not call it during render.
 */
export function useStableCallback<Args extends unknown[], Result>(
  callback: (...args: Args) => Result,
): (...args: Args) => Result {
  const callbackRef = useRef(callback)
  useLayoutEffect(() => {
    callbackRef.current = callback
  })
  return useCallback((...args: Args) => callbackRef.current(...args), [])
}
