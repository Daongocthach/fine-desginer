import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { selectSaveConflict } from '../stores/designer.selectors'
import { useDesignerStore } from '../stores/designer.store'

/**
 * The screen was saved elsewhere since this copy was loaded: saving stays stopped until the user
 * loads the latest design (dropping local edits). Shows a sticky toast offering that reload.
 */
export function useSaveConflictToast(screenId: string, reloadLatest: (options: { force: boolean }) => unknown) {
  const { t } = useTranslation()
  const saveConflict = useDesignerStore(selectSaveConflict)

  useEffect(() => {
    if (!saveConflict) return
    const toastId = `design-conflict-${screenId}`
    toast.error(t('designer.page.designConflict'), {
      id: toastId,
      description: t('designer.page.designConflictHint'),
      duration: Number.POSITIVE_INFINITY,
      action: {
        label: t('designer.page.designConflictReload'),
        onClick: () => {
          void reloadLatest({ force: true })
        },
      },
    })
    return () => {
      toast.dismiss(toastId)
    }
  }, [reloadLatest, saveConflict, screenId, t])

  return saveConflict
}
