import { useEffect } from 'react'
import { useScreen } from '@/features/screens/hooks'
import { REMOTE_DESIGN_POLL_MS } from '../constants'
import { useDesignerStoreApi } from '../stores/designer.store'
import { shouldLoadRemoteDesign } from '../utils/design-sync.utils'
import type { ReloadLatestOptions } from './useEditingLocale'

/**
 * Keeps an idle editor on the stored design. The screen's design version is
 * polled (and refetched on window focus); when another tab, user or a
 * translation edit saved a newer version and this editor has no pending
 * edits, the stored design is loaded. With pending edits nothing is loaded:
 * the next save is rejected as a conflict and the user chooses to reload.
 */
export function useDesignerRemoteSync(
  screenId: string,
  reloadLatest: (options: ReloadLatestOptions) => Promise<boolean>,
) {
  const store = useDesignerStoreApi()
  const { data } = useScreen(screenId, {
    refetchInterval: REMOTE_DESIGN_POLL_MS,
    refetchOnWindowFocus: true,
  })
  const remoteVersion = data?.id === screenId ? data.designVersion : undefined

  useEffect(() => {
    const state = store.getState()
    if (!shouldLoadRemoteDesign(remoteVersion, state)) return
    void reloadLatest({ ifRevision: state.documentRevision })
  }, [reloadLatest, remoteVersion, store])
}
