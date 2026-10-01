import { useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useBeforeUnload, unstable_usePrompt } from 'react-router-dom'
import { toast } from '@/common/components/ui/sonner'
import { useSaveScreenDesign } from '@/features/screens/hooks'
import type { DesignerWidget } from '@/features/widgets/types'
import { useStableCallback } from '@/hooks/useStableCallback'
import { getErrorMessage } from '@/services/api'
import {
  AUTOSAVE_DELAY_MS,
  AUTOSAVE_RETRY_DELAY_MS,
  GESTURE_SAVE_POLL_MS,
  MAX_GESTURE_SAVE_DEFERRAL_MS,
} from '../constants'
import { selectHasUnsavedChanges, selectSaveState } from '../stores/designer.selectors'
import {
  useDesignerActions,
  useDesignerStore,
  useDesignerStoreApi,
  type DesignerSaveState,
} from '../stores/designer.store'
import { toSaveScreenDesignPayload } from '../utils/design-payload.utils'
import { useActivePointers } from './useActivePointers'

interface DesignerAutosaveOptions {
  screenId: string
  /** Language whose texts the document holds. */
  locale: string | undefined
  /** The widgets to send for `locale` (see `useEditingLocale`). */
  widgetsForSave: (widgets: DesignerWidget[], locale: string | undefined) => DesignerWidget[]
  /** Called with what the server stored, before the document is marked as saved. */
  onSaved?: (locale: string | undefined, widgets: DesignerWidget[]) => void
}

/**
 * Saves the document shortly after it changes and retries failed saves. One
 * save runs at a time; edits made meanwhile are saved right after it. The
 * revision sent with each save lets the store ignore responses that arrive
 * after newer edits. Leaving the page with unsaved changes asks first.
 */
export function useDesignerAutosave({ screenId, locale, widgetsForSave, onSaved }: DesignerAutosaveOptions) {
  const { t } = useTranslation()
  const store = useDesignerStoreApi()
  const { markSaving, markSaved, markSaveError } = useDesignerActions()
  const saveState = useDesignerStore(selectSaveState)
  const hasUnsavedChanges = useDesignerStore(selectHasUnsavedChanges)
  const { mutateAsync: saveDesign } = useSaveScreenDesign()
  const activePointersRef = useActivePointers()
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inFlightRef = useRef(false)
  const queuedRef = useRef(false)
  const errorNotifiedRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const persist: () => Promise<void> = useStableCallback(async () => {
    if (inFlightRef.current) {
      queuedRef.current = true
      return
    }
    const { screen, widgets, documentRevision: revision } = store.getState()
    inFlightRef.current = true
    markSaving(revision)
    try {
      const saved = await saveDesign({
        id: screenId,
        payload: toSaveScreenDesignPayload(screen, widgetsForSave(widgets, locale), locale),
      })
      if (!mountedRef.current) return
      onSaved?.(locale, widgets)
      markSaved(revision, saved.designVersion)
      errorNotifiedRef.current = false
    } catch (error) {
      if (!mountedRef.current) return
      const message = getErrorMessage(error, t('designer.page.autosaveError'))
      markSaveError(revision, message)
      // One toast per failure streak; retries continue silently. A failure of an
      // older revision is not shown: newer edits are saved right after it.
      if (!errorNotifiedRef.current && store.getState().documentRevision === revision) {
        toast.error(t('designer.page.autosaveRetry', { message }))
        errorNotifiedRef.current = true
      }
    } finally {
      inFlightRef.current = false
      if (mountedRef.current && queuedRef.current) {
        queuedRef.current = false
        if (store.getState().documentRevision !== revision) void persist()
      }
    }
  })

  /** Saves now instead of waiting for the delay (Ctrl+S). */
  const flush = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    void persist()
  }, [persist])

  // (Re)starts the save delay whenever the revision or save state changes. It
  // listens to the store instead of subscribing React to the revision, so an
  // edit does not re-render the editor that calls this hook.
  useEffect(() => {
    const cancel = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
    const schedule = (saveState: DesignerSaveState) => {
      cancel()
      if (saveState !== 'dirty' && saveState !== 'error') return
      const delay = saveState === 'error' ? AUTOSAVE_RETRY_DELAY_MS : AUTOSAVE_DELAY_MS
      const deadline = Date.now() + delay + MAX_GESTURE_SAVE_DEFERRAL_MS
      const attempt = () => {
        // Let the current gesture finish first, but never postpone indefinitely.
        if (activePointersRef.current.size > 0 && Date.now() < deadline) {
          timerRef.current = setTimeout(attempt, GESTURE_SAVE_POLL_MS)
          return
        }
        timerRef.current = null
        flush()
      }
      timerRef.current = setTimeout(attempt, delay)
    }
    schedule(store.getState().saveState)
    const unsubscribe = store.subscribe((state, previous) => {
      if (state.documentRevision !== previous.documentRevision || state.saveState !== previous.saveState)
        schedule(state.saveState)
    })
    return () => {
      unsubscribe()
      cancel()
    }
  }, [activePointersRef, flush, store])

  useBeforeUnload(
    useCallback(
      (event) => {
        if (hasUnsavedChanges) event.preventDefault()
      },
      [hasUnsavedChanges],
    ),
  )
  unstable_usePrompt({ when: hasUnsavedChanges, message: t('designer.page.leavePrompt') })

  return { flush, saveState, hasUnsavedChanges }
}
