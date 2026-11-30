import { AlertTriangle, Play, Square } from 'lucide-react'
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
import { cn } from '@/utils/cn'
import { useUpdateProject } from '../hooks/useProjects'
import type { Project } from '../types'

/** Confirms starting a stopped project or stopping a running one. */
export function ProjectStatusDialog({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const { t } = useTranslation()
  const updateProject = useUpdateProject()
  const running = project?.status === 'RUNNING'
  const modal = running ? 'projects.stopModal' : 'projects.startModal'

  const confirm = async () => {
    if (!project) return
    try {
      await updateProject.mutateAsync({ id: project.id, payload: { status: running ? 'STOPPED' : 'RUNNING' } })
      toast.success(
        running
          ? t('projects.toast.stopped', { name: project.name })
          : t('projects.toast.started', { name: project.name }),
      )
      onClose()
    } catch (error) {
      toast.error(getErrorMessage(error, t('projects.toast.statusFailed')))
    }
  }

  return (
    <AlertDialog open={Boolean(project)} onOpenChange={(open) => !open && !updateProject.isPending && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="flex items-center gap-2.5 mb-1">
            <span
              className={cn(
                'p-2 rounded-xl flex items-center justify-center shrink-0',
                running ? 'bg-destructive/10 text-destructive' : 'bg-success/15 text-success',
              )}
              aria-hidden="true"
            >
              {running ? <AlertTriangle size={20} /> : <Play size={20} className="fill-current" />}
            </span>
            <AlertDialogTitle>{t(`${modal}.title`)}</AlertDialogTitle>
          </div>
          <AlertDialogDescription className="text-foreground/80">
            {t(`${modal}.description`, { name: project?.name ?? '' })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={updateProject.isPending}>{t(`${modal}.cancel`)}</AlertDialogCancel>
          <AlertDialogAction
            disabled={updateProject.isPending}
            onClick={(event) => {
              event.preventDefault()
              void confirm()
            }}
            className={
              running
                ? 'bg-destructive hover:bg-destructive/90 text-destructive-foreground focus:ring-destructive'
                : 'bg-success hover:bg-success/90 text-success-foreground focus:ring-success'
            }
          >
            {running ? <Square size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
            {updateProject.isPending ? t('projects.createModal.saving') : t(`${modal}.confirm`)}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
