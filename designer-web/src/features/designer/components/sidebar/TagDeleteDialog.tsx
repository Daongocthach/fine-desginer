import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import { toast } from '@/common/components/ui/sonner'
import { useDeleteTag } from '@/features/tags/hooks'
import { useDesignerStore, useDesignerStoreApi } from '@/features/designer/stores/designer.store'
import { useDesignerSaveFlush } from '@/features/designer/designer-save.context'
import { screenKeys } from '@/features/screens/screens.keys'
import { getErrorMessage } from '@/services/api'
import { tagUsageKeys } from '../../designer.keys'
import { isDesignerDocumentClean } from '../../utils/design-sync.utils'
import { waitForSavedDocument } from '../../utils/wait-for-saved-document'
import { TagDeleteImpactNotice } from './TagDeleteImpactNotice'

interface TagDeleteDialogProps {
  projectId: string
  tag: { id: string; name: string } | null
  onClose: () => void
  onShowUsages: (tagId: string) => void
}

/** Confirms deleting a tag; the server also removes its bindings from the screens. */
export function TagDeleteDialog({ projectId, tag, onClose, onShowUsages }: TagDeleteDialogProps) {
  const { t } = useTranslation()
  const deleteTag = useDeleteTag()
  const queryClient = useQueryClient()
  const store = useDesignerStoreApi()
  const flush = useDesignerSaveFlush()
  const [savingScreen, setSavingScreen] = useState(false)

  const usedInOpenScreen = useDesignerStore(
    (state) =>
      Boolean(tag) && state.widgets.some((widget) => widget.bindings?.some((binding) => binding.tagId === tag?.id)),
  )
  const saveConflict = useDesignerStore((state) => state.saveConflict)
  const documentLocked = useDesignerStore((state) => state.documentLocked)

  const isPending = deleteTag.isPending || savingScreen
  const deleteDisabled = isPending || (usedInOpenScreen && (saveConflict || documentLocked))

  const removeTag = async () => {
    if (!tag) return
    if (usedInOpenScreen && !isDesignerDocumentClean(store.getState())) {
      setSavingScreen(true)
      try {
        const result = await waitForSavedDocument(store, flush)
        if (result !== 'saved') {
          toast.error(t('designer.dataTab.deleteDialog.saveFailed'))
          return
        }
      } finally {
        setSavingScreen(false)
      }
    }

    try {
      const result = await deleteTag.mutateAsync({ id: tag.id, projectId })

      // The server removed the bindings from the screen documents: the open
      // designer (saved) loads its new version at once.
      void queryClient.invalidateQueries({ queryKey: screenKeys.all })
      void queryClient.invalidateQueries({ queryKey: tagUsageKeys.project(projectId) })

      onClose()
      const cleanup = result.cleanup
      toast.success(
        cleanup?.bindings
          ? t('designer.dataTab.toast.deletedWithBindings', {
              count: cleanup.bindings,
              screens: cleanup.screenIds.length,
            })
          : t('designer.dataTab.toast.deleted'),
      )
    } catch (error) {
      toast.error(getErrorMessage(error, t('designer.dataTab.toast.deleteFailed')))
    }
  }

  return (
    <AlertDialog open={Boolean(tag)} onOpenChange={(open) => !open && !isPending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('designer.dataTab.deleteDialog.title')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('designer.dataTab.deleteDialog.description', { name: tag?.name ?? '' })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {tag && (
          <TagDeleteImpactNotice
            projectId={projectId}
            tagId={tag.id}
            onShowUsages={() => {
              onShowUsages(tag.id)
              onClose()
            }}
          />
        )}
        {usedInOpenScreen && saveConflict && (
          <p className="text-xs text-muted-foreground">{t('designer.dataTab.deleteDialog.saveConflict')}</p>
        )}
        {usedInOpenScreen && !saveConflict && documentLocked && (
          <p className="text-xs text-muted-foreground">{t('designer.dataTab.deleteDialog.locked')}</p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={deleteDisabled}
            onClick={(event) => {
              event.preventDefault()
              void removeTag()
            }}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            <Trash2 size={16} aria-hidden="true" />
            {savingScreen
              ? t('designer.dataTab.deleteDialog.savingScreen')
              : deleteTag.isPending
                ? t('common.deleting')
                : t('designer.dataTab.deleteTag')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
