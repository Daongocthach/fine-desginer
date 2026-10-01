import { useCallback, useState } from 'react'

/** Popups opened from popups stack up to this depth; further opens are ignored. */
export const MAX_POPUP_DEPTH = 8

const NO_POPUPS: string[] = []

/**
 * Popups open on a screen, innermost last. The stack belongs to `ownerId` (the
 * open screen): it is empty again as soon as the owner changes, so a popup
 * never stays open after navigating. The callbacks are stable, so memoized
 * widgets are not re-rendered by polls or clock ticks.
 */
export function usePopupStack(ownerId: string) {
  const [state, setState] = useState<{ ownerId: string; ids: string[] }>({ ownerId, ids: [] })
  const stack = state.ownerId === ownerId ? state.ids : NO_POPUPS

  const open = useCallback(
    (popupId: string) =>
      setState((current) => {
        const ids = current.ownerId === ownerId ? current.ids : []
        return ids.includes(popupId) || ids.length >= MAX_POPUP_DEPTH
          ? { ownerId, ids }
          : { ownerId, ids: [...ids, popupId] }
      }),
    [ownerId],
  )

  const close = useCallback(
    () => setState((current) => ({ ownerId, ids: (current.ownerId === ownerId ? current.ids : []).slice(0, -1) })),
    [ownerId],
  )

  const clear = useCallback(() => setState({ ownerId, ids: [] }), [ownerId])

  return { stack, activeId: stack.at(-1), open, close, clear }
}
