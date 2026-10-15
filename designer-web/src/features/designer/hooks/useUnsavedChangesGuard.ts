import { useEffect, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useBeforeUnload, useBlocker } from 'react-router-dom'
import { confirmDialog } from '@/common/components/feedback'
import { toast } from '@/common/components/ui/sonner'
import { useStableCallback } from '@/hooks/useStableCallback'
import { LEAVE_SAVE_WAIT_MS } from '../constants'
import { selectHasUnsavedChanges } from '../stores/designer.selectors'
import { useDesignerStoreApi } from '../stores/designer.store'

type DesignerStoreApi = ReturnType<typeof useDesignerStoreApi>

/**
 * Resolves true once every edit is saved, false when saving fails, hits a
 * conflict or does not finish within `timeoutMs`.
 */
function waitUntilSaved(store: DesignerStoreApi, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false
    const finish = (saved: boolean) => {
      if (settled) return
      settled = true
      unsubscribe()
      clearTimeout(timer)
      resolve(saved)
    }
    const check = (state: ReturnType<DesignerStoreApi['getState']>) => {
      if (!selectHasUnsavedChanges(state)) finish(true)
      else if (state.saveState === 'error' || state.saveConflict) finish(false)
    }
    const unsubscribe = store.subscribe(check)
    const timer = setTimeout(() => finish(false), timeoutMs)
    check(store.getState())
  })
}

/**
 * Keeps unsaved designer edits from being lost when leaving the page. In-app
 * navigation (another screen, preview, projects...) first saves the pending
 * edits and leaves once they are stored; only when saving fails or takes too
 * long does it ask, with the app's own confirm dialog instead of the browser's.
 * Changes of the query string or history state on the same page are not
 * blocked. Closing or reloading the tab can only be guarded by the browser's
 * built-in prompt, which cannot be styled.
 */
export function useUnsavedChangesGuard(hasUnsavedChanges: boolean, flush: () => void) {
  const { t } = useTranslation()
  const store = useDesignerStoreApi()
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      selectHasUnsavedChanges(store.getState()) && currentLocation.pathname !== nextLocation.pathname,
  )
  const blockerRef = useRef(blocker)
  useLayoutEffect(() => {
    blockerRef.current = blocker
  })
  /** Key of the blocked navigation being handled, so it is handled once. */
  const handlingRef = useRef<string | null>(null)

  const resolveBlocked = useStableCallback(async (key: string) => {
    const isCurrent = () => blockerRef.current.state === 'blocked' && blockerRef.current.location.key === key
    flush()
    const toastId = toast.loading(t('designer.page.leaveSaving'))
    const saved = await waitUntilSaved(store, LEAVE_SAVE_WAIT_MS)
    toast.dismiss(toastId)
    if (!isCurrent()) return
    if (saved) {
      blockerRef.current.proceed?.()
      return
    }
    const leave = await confirmDialog({
      title: t('designer.page.leaveTitle'),
      message: t('designer.page.leaveUnsaved'),
      confirmLabel: t('designer.page.leaveConfirm'),
      cancelLabel: t('designer.page.leaveStay'),
      destructive: true,
    })
    if (!isCurrent()) return
    if (leave) blockerRef.current.proceed?.()
    else blockerRef.current.reset?.()
  })

  const blockedKey = blocker.state === 'blocked' ? blocker.location.key : null
  useEffect(() => {
    if (!blockedKey || handlingRef.current === blockedKey) return
    handlingRef.current = blockedKey
    void resolveBlocked(blockedKey).finally(() => {
      if (handlingRef.current === blockedKey) handlingRef.current = null
    })
  }, [blockedKey, resolveBlocked])

  useBeforeUnload(
    useStableCallback((event: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) event.preventDefault()
    }),
  )
}
