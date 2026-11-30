import { useTranslation } from 'react-i18next'
import { Trash2 } from 'lucide-react'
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
import { getErrorMessage } from '@/services/api'
import type { WorkspaceSymbolDialogState } from '../../hooks/useWorkspaceSymbols'
import { TagArrayDialog } from '../TagArrayDialog'
import { TemplateBindingDialog } from '../TemplateBindingDialog'

interface WorkspaceSymbolDialogsProps extends WorkspaceSymbolDialogState {
  projectId?: string
  tags: React.ComponentProps<typeof TemplateBindingDialog>['tags']
}

/** Dialogs of the project-component flows: repeat for tags, bind tags on insert, delete. */
export function WorkspaceSymbolDialogs({
  projectId,
  tags,
  tagArray,
  setTagArray,
  pendingInsert,
  setPendingInsert,
  symbolToDelete,
  setSymbolToDelete,
  deleteSymbol,
}: WorkspaceSymbolDialogsProps) {
  const { t } = useTranslation()

  return (
    <>
      <TagArrayDialog
        open={tagArray.open}
        template={tagArray.template}
        onOpenChange={(open) => setTagArray((current) => ({ ...current, open }))}
        projectId={projectId}
      />
      <TemplateBindingDialog
        request={pendingInsert}
        tags={tags}
        onCancel={() => setPendingInsert(null)}
        onConfirm={(slotTags) => {
          if (!pendingInsert) return
          pendingInsert.place(slotTags ?? {})
          setPendingInsert(null)
          if (slotTags)
            toast.success(
              t('designer.templateBinding.inserted', { count: Object.values(slotTags).filter(Boolean).length }),
            )
        }}
      />
      <AlertDialog open={Boolean(symbolToDelete)} onOpenChange={(open) => !open && setSymbolToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('designer.symbols.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('designer.symbols.deleteDescription', { name: symbolToDelete?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!symbolToDelete) return
                deleteSymbol.mutate(symbolToDelete.id, {
                  onSuccess: () => toast.success(t('designer.symbols.deleted', { name: symbolToDelete.name })),
                  onError: (error) => toast.error(getErrorMessage(error, t('designer.symbols.deleteFailed'))),
                })
                setSymbolToDelete(null)
              }}
            >
              <Trash2 size={16} aria-hidden="true" />
              {t('designer.symbols.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
