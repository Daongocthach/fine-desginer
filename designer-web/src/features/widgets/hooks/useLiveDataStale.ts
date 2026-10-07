import { createContext, useContext, type ReactNode, createElement } from 'react'

const LiveDataStaleContext = createContext<boolean>(false)

export function LiveDataStaleProvider({ stale, children }: { stale: boolean; children: ReactNode }) {
  return createElement(LiveDataStaleContext.Provider, { value: stale }, children)
}

/**
 * Returns whether the live data stream is considered stale across the screen (E9).
 */
export function useLiveDataStale(): boolean {
  return useContext(LiveDataStaleContext)
}
