import { Trash2 } from 'lucide-react'
import { buttonVariants } from '@/common/components/ui/button'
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
import { useDeleteProject } from '../hooks/useProjects'
import type { Project } from '../types'

/** Confirms deleting a project; stays open when the request fails so it can be retried. */
export function DeleteProjectDialog({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const { t } = useTranslation()
  const deleteProject = useDeleteProject()

  const confirm = async () => {
    if (!project) return
    try {
      await deleteProject.mutateAsync(project.id)
      toast.success(t('projects.toast.deleted', { name: project.name }))
      onClose()
    } catch (error) {
      toast.error(getErrorMessage(error, t('projects.toast.deleteFailed')))
    }
  }

  return (
    <AlertDialog open={Boolean(project)} onOpenChange={(open) => !open && !deleteProject.isPending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('projects.deleteModal.title')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('projects.deleteModal.description', { name: project?.name ?? '' })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleteProject.isPending}>{t('projects.deleteModal.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              event.preventDefault()
              void confirm()
            }}
            disabled={deleteProject.isPending}
            className={buttonVariants({ variant: 'destructive' })}
          >
            <Trash2 size={16} aria-hidden="true" />
            {deleteProject.isPending ? t('projects.deleteModal.deleting') : t('projects.deleteModal.confirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
