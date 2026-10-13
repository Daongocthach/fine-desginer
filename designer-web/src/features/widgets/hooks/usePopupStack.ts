import { useCallback, useMemo, useState } from 'react'
import type { PopupTagMap } from '../utils/popup-params.utils'

/** Popups opened from popups stack up to this depth; further opens are ignored. */
export const MAX_POPUP_DEPTH = 8

const NO_POPUPS: string[] = []
const NO_TAG_MAPS: Readonly<Record<string, PopupTagMap | undefined>> = {}

interface PopupStackState {
  ownerId: string
  ids: string[]
  /** Tag map each open popup was opened with (parameterized popups). */
  tagMaps: Record<string, PopupTagMap | undefined>
}

/**
 * Popups open on a screen, innermost last. The stack belongs to `ownerId` (the
 * open screen): it is empty again as soon as the owner changes, so a popup
 * never stays open after navigating. The callbacks are stable, so memoized
 * widgets are not re-rendered by polls or clock ticks.
 */
export function usePopupStack(ownerId: string) {
  const [state, setState] = useState<PopupStackState>({ ownerId, ids: [], tagMaps: {} })
  const own = state.ownerId === ownerId
  const stack = own ? state.ids : NO_POPUPS
  const tagMaps = own ? state.tagMaps : NO_TAG_MAPS

  const open = useCallback(
    (popupId: string, tagMap?: PopupTagMap) =>
      setState((current) => {
        const ids = current.ownerId === ownerId ? current.ids : []
        const maps = current.ownerId === ownerId ? current.tagMaps : {}
        if (ids.includes(popupId)) return { ownerId, ids, tagMaps: { ...maps, [popupId]: tagMap } }
        if (ids.length >= MAX_POPUP_DEPTH) return { ownerId, ids, tagMaps: maps }
        return { ownerId, ids: [...ids, popupId], tagMaps: { ...maps, [popupId]: tagMap } }
      }),
    [ownerId],
  )

  const close = useCallback(
    () =>
      setState((current) => {
        const ids = current.ownerId === ownerId ? current.ids : []
        const closed = ids.at(-1)
        const tagMaps = { ...(current.ownerId === ownerId ? current.tagMaps : {}) }
        if (closed) delete tagMaps[closed]
        return { ownerId, ids: ids.slice(0, -1), tagMaps }
      }),
    [ownerId],
  )

  const clear = useCallback(() => setState({ ownerId, ids: [], tagMaps: {} }), [ownerId])
  const activeId = stack.at(-1)
  const activeTagMap = activeId ? tagMaps[activeId] : undefined

  return useMemo(
    () => ({ stack, activeId, activeTagMap, tagMaps, open, close, clear }),
    [stack, activeId, activeTagMap, tagMaps, open, close, clear],
  )
}
