import { Archive, ArchiveRestore } from 'lucide-react'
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
import { getErrorMessage } from '@/services/api'
import { useSetProjectArchived } from '../hooks/useProjects'
import type { Project } from '../types'

/** Confirms filing a project under the Archive tab, or moving an archived one (`project.archivedAt`) back. */
export function ArchiveProjectDialog({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const { t } = useTranslation()
  const setArchived = useSetProjectArchived()
  const restoring = Boolean(project?.archivedAt)
  const name = project?.name ?? ''

  const confirm = async () => {
    if (!project) return
    try {
      await setArchived.mutateAsync({ id: project.id, archived: !restoring })
      toast.success(t(restoring ? 'projects.toast.restored' : 'projects.toast.archived', { name: project.name }))
      onClose()
    } catch (error) {
      toast.error(
        getErrorMessage(error, t(restoring ? 'projects.toast.restoreFailed' : 'projects.toast.archiveFailed')),
      )
    }
  }

  return (
    <AlertDialog open={Boolean(project)} onOpenChange={(open) => !open && !setArchived.isPending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t(restoring ? 'projects.archiveModal.restoreTitle' : 'projects.archiveModal.archiveTitle')}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t(restoring ? 'projects.archiveModal.restoreDescription' : 'projects.archiveModal.archiveDescription', {
              name,
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={setArchived.isPending}>{t('projects.archiveModal.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              event.preventDefault()
              void confirm()
            }}
            disabled={setArchived.isPending}
          >
            {restoring ? <ArchiveRestore size={16} aria-hidden="true" /> : <Archive size={16} aria-hidden="true" />}
            {setArchived.isPending
              ? t('projects.archiveModal.pending')
              : t(restoring ? 'projects.archiveModal.restoreConfirm' : 'projects.archiveModal.archiveConfirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
