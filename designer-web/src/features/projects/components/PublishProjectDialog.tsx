import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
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
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { projectKeys } from '../projects.keys'
import { useReleaseBuild } from '../hooks/useProjectReleases'
import { usePublishProject } from '../hooks/useProjects'
import type { Project, ProjectRelease } from '../types'
import { ReleaseBuildProgress } from './releases/ReleaseBuildProgress'
import { ProjectRuntimeAddressSection } from './runtime-port/ProjectRuntimeAddressSection'

/**
 * Fixes the current design as a new release and follows its Runtime build.
 * Success is reported only when the build is READY; closing the dialog while
 * it builds keeps it running in the background.
 */
export function PublishProjectDialog({ project, onClose }: { project: Project | null; onClose: () => void }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const publishProject = usePublishProject()
  // The build is followed even after the dialog is closed ("run in background").
  const [tracked, setTracked] = useState<{ projectId: string; releaseId: string } | null>(null)
  const name = project?.name ?? ''
  const open = useRef(false)
  useEffect(() => {
    open.current = Boolean(project)
  }, [project])
  const notify = useCallback(
    (release: ProjectRelease) => {
      // A build that finished in the background does not reappear when the dialog opens again.
      if (!open.current) setTracked(null)
      if (release.status === 'READY') {
        toast.success(t('projects.toast.buildReady', { version: release.version }))
        if (project?.id) {
          void queryClient.invalidateQueries({ queryKey: projectKeys.detail(project.id) })
          void queryClient.invalidateQueries({ queryKey: projectKeys.runtimePort(project.id) })
          void queryClient.invalidateQueries({ queryKey: projectKeys.list() })
        }
      } else {
        toast.error(
          t('projects.toast.buildFailed', {
            version: release.version,
            message: release.buildError ?? t('errors.generic'),
          }),
        )
      }
    },
    [project, queryClient, t],
  )
  const build = useReleaseBuild(tracked?.projectId, tracked?.releaseId, notify)
  // Only the build of the project this dialog shows.
  const releaseId = tracked && tracked.projectId === project?.id ? tracked.releaseId : undefined
  const release = releaseId ? build.release : undefined

  const close = () => {
    if (!build.pending) setTracked(null)
    publishProject.reset()
    onClose()
  }
  const confirm = async () => {
    if (!project) return
    try {
      const published = await publishProject.mutateAsync(project.id)
      setTracked({ projectId: project.id, releaseId: published.release.id })
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(project.id) })
      void queryClient.invalidateQueries({ queryKey: projectKeys.runtimePort(project.id) })
      toast.info(t('projects.toast.publishQueued', { name: project.name, version: published.release.version }))
    } catch (error) {
      toast.error(getErrorMessage(error, t('projects.toast.publishFailed')))
    }
  }

  return (
    <AlertDialog open={Boolean(project)} onOpenChange={(open) => !open && !publishProject.isPending && close()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <div className="mb-1 flex items-center gap-2.5">
            <span
              className="flex shrink-0 items-center justify-center rounded-md bg-primary/15 p-2 text-primary"
              aria-hidden="true"
            >
              <Upload size={20} />
            </span>
            <AlertDialogTitle>{t('projects.publishModal.title')}</AlertDialogTitle>
          </div>
          <AlertDialogDescription>{t('projects.publishModal.description', { name })}</AlertDialogDescription>
        </AlertDialogHeader>
        {release ? (
          <ReleaseBuildProgress release={release} />
        ) : (
          <p className="text-xs text-muted-foreground">{t('projects.publishModal.hint')}</p>
        )}
        {project && <ProjectRuntimeAddressSection project={project} />}
        <AlertDialogFooter>
          {releaseId ? (
            <Button type="button" variant={build.pending ? 'outline' : 'default'} onClick={close}>
              {build.pending ? t('projects.publishModal.background') : t('projects.publishModal.close')}
            </Button>
          ) : (
            <>
              <AlertDialogCancel disabled={publishProject.isPending}>{t('common.cancel')}</AlertDialogCancel>
              <AlertDialogAction
                disabled={publishProject.isPending}
                onClick={(event) => {
                  event.preventDefault()
                  void confirm()
                }}
              >
                <Upload size={16} aria-hidden="true" />
                {publishProject.isPending ? t('projects.publishModal.publishing') : t('projects.publishModal.confirm')}
              </AlertDialogAction>
            </>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
