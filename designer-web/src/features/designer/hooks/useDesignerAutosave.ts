import { useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { toastError } from '@/common/components/ui/sonner'
import { useSaveScreenDesign } from '@/features/screens/hooks'
import { isClientValidationError, isDesignVersionConflict } from '@/features/screens/utils'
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
import { useUnsavedChangesGuard } from './useUnsavedChangesGuard'
import type { DesignerCollaboration } from './useDesignerCollaboration'

/** Saves repeated in a row after collaborators' versions were adopted, before giving up with a conflict. */
const MAX_COLLAB_CONFLICT_RETRIES = 5

interface DesignerAutosaveOptions {
  screenId: string
  /** Language whose texts the document holds. */
  locale: string | undefined
  /** The widgets to send for `locale` (see `useEditingLocale`). */
  widgetsForSave: (widgets: DesignerWidget[], locale: string | undefined) => DesignerWidget[]
  /** Called with what the server stored, before the document is marked as saved. */
  onSaved?: (locale: string | undefined, widgets: DesignerWidget[]) => void
  /** Real-time collaboration on the screen (see `useDesignerCollaboration`). */
  collaboration?: DesignerCollaboration
  /** VIEW access: the server refuses saves, so nothing is saved nor guarded on leave. */
  readOnly?: boolean
}

/**
 * Saves the document shortly after it changes and retries failed saves. One
 * save runs at a time; edits made meanwhile are saved right after it. The
 * revision sent with each save lets the store ignore responses that arrive
 * after newer edits. Each save also carries the server design version it is
 * based on: when the screen was saved elsewhere since, the server rejects it
 * and saving stops (`saveConflict`) until the latest design is loaded, so
 * widgets deleted elsewhere are never brought back. Leaving the page with
 * unsaved changes saves them first and asks (in-app dialog) only if that fails.
 */
export function useDesignerAutosave({
  screenId,
  locale,
  widgetsForSave,
  onSaved,
  collaboration,
  readOnly = false,
}: DesignerAutosaveOptions) {
  const { t } = useTranslation()
  const store = useDesignerStoreApi()
  const { markSaving, markSaved, markSaveError, markSaveConflict } = useDesignerActions()
  const saveState = useDesignerStore(selectSaveState)
  const hasUnsavedChanges = useDesignerStore(selectHasUnsavedChanges)
  const { mutateAsync: saveDesign } = useSaveScreenDesign()
  const activePointersRef = useActivePointers()
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inFlightRef = useRef(false)
  const queuedRef = useRef(false)
  const errorNotifiedRef = useRef(false)
  const mountedRef = useRef(true)
  const conflictRetriesRef = useRef(0)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const persist: () => Promise<void> = useStableCallback(async () => {
    if (readOnly) return
    if (inFlightRef.current) {
      queuedRef.current = true
      return
    }
    const { screen, widgets, documentRevision: revision, serverVersion, saveConflict } = store.getState()
    // An outdated copy must not be saved; the conflict is resolved by loading the latest design.
    if (saveConflict) return
    inFlightRef.current = true
    markSaving(revision)
    let retry = false
    try {
      const clientId = collaboration?.clientId()
      const saved = await saveDesign({
        id: screenId,
        payload: {
          ...toSaveScreenDesignPayload(screen, widgetsForSave(widgets, locale), locale),
          expectedVersion: serverVersion,
          ...(clientId ? { clientId } : {}),
        },
      })
      if (!mountedRef.current) return
      onSaved?.(locale, widgets)
      markSaved(revision, saved.designVersion)
      errorNotifiedRef.current = false
      conflictRetriesRef.current = 0
    } catch (error) {
      if (!mountedRef.current) return
      if (isDesignVersionConflict(error)) {
        // Collaborators saved meanwhile and this editor already shows their
        // changes: save the merged document again on top of their version.
        if (
          collaboration &&
          conflictRetriesRef.current < MAX_COLLAB_CONFLICT_RETRIES &&
          (await collaboration.resolveConflict(serverVersion))
        ) {
          conflictRetriesRef.current += 1
          retry = mountedRef.current
          return
        }
        conflictRetriesRef.current = 0
        if (mountedRef.current) markSaveConflict(t('designer.page.designConflict'))
        return
      }
      const message = getErrorMessage(error, t('designer.page.autosaveError'))
      const retryable = !isClientValidationError(error)
      markSaveError(revision, message, retryable)
      // One toast per failure streak; retries continue silently. A failure of an
      // older revision is not shown: newer edits are saved right after it.
      if (!errorNotifiedRef.current && store.getState().documentRevision === revision) {
        toastError(t(retryable ? 'designer.page.autosaveRetry' : 'designer.page.autosaveRejected', { message }))
        errorNotifiedRef.current = true
      }
    } finally {
      inFlightRef.current = false
      if (retry) {
        queuedRef.current = false
        void persist()
      } else if (mountedRef.current && queuedRef.current) {
        queuedRef.current = false
        const latest = store.getState()
        if (latest.documentRevision !== revision && !latest.saveConflict) void persist()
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
      if (readOnly || (saveState !== 'dirty' && saveState !== 'error')) return
      const state = store.getState()
      if (saveState === 'error' && !state.saveRetryable) return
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
      // A rejected design is not retried, so the next edit's failure is a new streak worth a toast.
      if (
        state.documentRevision !== previous.documentRevision &&
        previous.saveState === 'error' &&
        !previous.saveRetryable
      )
        errorNotifiedRef.current = false
      if (state.documentRevision !== previous.documentRevision || state.saveState !== previous.saveState)
        schedule(state.saveState)
    })
    return () => {
      unsubscribe()
      cancel()
    }
  }, [activePointersRef, flush, readOnly, store])

  useEffect(() => {
    collaboration?.registerFlush(flush)
    return () => collaboration?.registerFlush(null)
  }, [collaboration, flush])

  useUnsavedChangesGuard(hasUnsavedChanges && !readOnly, flush)

  return { flush, saveState, hasUnsavedChanges: hasUnsavedChanges && !readOnly }
}
