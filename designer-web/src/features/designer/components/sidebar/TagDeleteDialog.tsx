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
import { useDesignerStore } from '@/features/designer/stores/designer.store'
import { screenKeys } from '@/features/screens/screens.keys'
import { getErrorMessage } from '@/services/api'
import { tagUsageKeys } from '../../designer.keys'
import { isDesignerDocumentClean } from '../../utils/design-sync.utils'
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
  // Deleting rewrites the documents bound to the tag: the open screen must be saved first, or its next save conflicts.
  const openScreenBusy = useDesignerStore(
    (state) =>
      Boolean(tag) &&
      !isDesignerDocumentClean(state) &&
      state.widgets.some((widget) => widget.bindings?.some((binding) => binding.tagId === tag?.id)),
  )

  const removeTag = async () => {
    if (!tag) return
    try {
      const result = await deleteTag.mutateAsync({ id: tag.id, projectId })

      // The server removed the bindings from the screen documents: the open
      // designer (saved, see `openScreenBusy`) loads its new version at once.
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
    <AlertDialog open={Boolean(tag)} onOpenChange={(open) => !open && onClose()}>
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
        {openScreenBusy && (
          <p className="text-xs text-muted-foreground">{t('designer.dataTab.deleteDialog.waitForSave')}</p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteTag.isPending}>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={deleteTag.isPending || openScreenBusy}
            onClick={(event) => {
              event.preventDefault()
              void removeTag()
            }}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {deleteTag.isPending ? t('common.deleting') : t('designer.dataTab.deleteTag')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
