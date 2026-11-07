import type { DesignerStoreApi } from '../stores/designer.store'
import { isDesignerDocumentClean } from './design-sync.utils'

export type SavedDocumentOutcome = 'saved' | 'conflict' | 'locked' | 'timeout'

/**
 * Awaits until the open screen's document has been saved to the server.
 * Returns 'saved' if already clean or upon save completion, 'conflict' if a
 * save conflict was detected, 'locked' if the document is locked by AI,
 * or 'timeout' if save did not complete within `timeoutMs`.
 */
export function waitForSavedDocument(
  store: DesignerStoreApi,
  flush: (() => void) | null,
  timeoutMs = 15_000,
): Promise<SavedDocumentOutcome> {
  const current = store.getState()
  if (isDesignerDocumentClean(current)) return Promise.resolve('saved')
  if (current.saveConflict) return Promise.resolve('conflict')
  if (current.documentLocked) return Promise.resolve('locked')

  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | null = null
    let unsubscribe: (() => void) | null = null
    let settled = false

    const finish = (result: SavedDocumentOutcome) => {
      if (settled) return
      settled = true
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
      if (unsubscribe !== null) {
        unsubscribe()
        unsubscribe = null
      }
      resolve(result)
    }

    timer = setTimeout(() => {
      finish('timeout')
    }, timeoutMs)

    unsubscribe = store.subscribe((state) => {
      if (isDesignerDocumentClean(state)) {
        finish('saved')
      } else if (state.saveConflict) {
        finish('conflict')
      } else if (state.documentLocked) {
        finish('locked')
      }
    })

    if (settled && unsubscribe !== null) {
      unsubscribe()
      unsubscribe = null
      return
    }

    flush?.()
  })
}
