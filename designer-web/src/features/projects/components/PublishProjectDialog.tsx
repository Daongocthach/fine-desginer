import { Upload } from 'lucide-react'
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
import { usePublishProject } from '../hooks/useProjects'
import type { Project } from '../types'

/** Confirms snapshotting the current design as a new runtime version. */
export function PublishProjectDialog({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const { t } = useTranslation()
  const publishProject = usePublishProject()

  const confirm = async () => {
    if (!project) return
    try {
      const published = await publishProject.mutateAsync(project.id)
      toast.success(t('projects.toast.published', { name: project.name, version: published.publishedVersion }))
      onClose()
    } catch (error) {
      toast.error(getErrorMessage(error, t('projects.toast.publishFailed')))
    }
  }

  return (
    <AlertDialog open={Boolean(project)} onOpenChange={(open) => !open && !publishProject.isPending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span
              className="flex shrink-0 items-center justify-center rounded-md bg-blue-100 p-2 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400"
              aria-hidden="true"
            >
              <Upload size={20} />
            </span>
            <AlertDialogTitle>{t('projects.publishModal.title')}</AlertDialogTitle>
          </div>
          <AlertDialogDescription>
            {t('projects.publishModal.description', { name: project?.name ?? '' })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={publishProject.isPending}>{t('common.cancel')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={publishProject.isPending}
            onClick={(event) => {
              event.preventDefault()
              void confirm()
            }}
          >
            {publishProject.isPending ? t('projects.publishModal.publishing') : t('projects.publishModal.confirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
