import { AlertTriangle, Play } from 'lucide-react'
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
                running
                  ? 'bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400'
                  : 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
              )}
              aria-hidden="true"
            >
              {running ? <AlertTriangle size={20} /> : <Play size={20} className="fill-current" />}
            </span>
            <AlertDialogTitle>{t(`${modal}.title`)}</AlertDialogTitle>
          </div>
          <AlertDialogDescription className="text-slate-600 dark:text-slate-400">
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
                ? 'bg-amber-600 hover:bg-amber-700 text-white focus:ring-amber-600'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white focus:ring-emerald-600'
            }
          >
            {updateProject.isPending ? t('projects.createModal.saving') : t(`${modal}.confirm`)}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
