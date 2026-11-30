import { createContext, useContext, useLayoutEffect, useRef } from 'react'
import type { TagValueSnapshot } from '@/features/tags/types'

/** The newest tag snapshot of the canvas, read when an action runs (not when the widget last rendered). */
export interface LatestTagValues {
  readonly current: TagValueSnapshot | undefined
}

/**
 * A widget re-renders only when the tags it shows change (`WidgetRenderer` memo), so the snapshot
 * of its last render can be old for the tags its actions read (a WRITE_TAG toggle or increment of
 * an unbound tag). Actions read this instead; it always holds the canvas's newest snapshot.
 */
export const LatestTagValuesContext = createContext<LatestTagValues | null>(null)

/** Canvas side: a stable holder that follows `values` after every render. */
export function useLatestTagValuesHolder(values: TagValueSnapshot | undefined): LatestTagValues {
  const holder = useRef(values)
  useLayoutEffect(() => {
    holder.current = values
  })
  return holder
}

/** Widget side: the canvas's holder, or null outside a runtime canvas. */
export function useLatestTagValues(): LatestTagValues | null {
  return useContext(LatestTagValuesContext)
}

/** Newest snapshot when a canvas provides one, else the snapshot the widget rendered with. */
export function newestValues(
  latest: LatestTagValues | null,
  rendered: TagValueSnapshot | undefined,
): TagValueSnapshot | undefined {
  return latest ? latest.current : rendered
}
