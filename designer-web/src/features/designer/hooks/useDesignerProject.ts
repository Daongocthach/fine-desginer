import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/common/components/ui/sonner'
import { PROJECT_REFRESH_MS } from '@/features/projects/constants'
import { useProject, usePublishProject, useReleaseBuild, useUpdateProject } from '@/features/projects/hooks'
import type { ProjectRelease } from '@/features/projects/types'
import { getErrorMessage } from '@/services/api'

/**
 * The project of the open screen, kept fresh while the tab is visible, with
 * the start/stop and publish actions of the designer header.
 */
export function useDesignerProject(projectId: string | undefined) {
  const { t } = useTranslation()
  const { data: project } = useProject(projectId, { refetchInterval: PROJECT_REFRESH_MS })
  const updateProject = useUpdateProject()
  const publishProject = usePublishProject()
  const { mutateAsync: updateProjectAsync } = updateProject
  const { mutateAsync: publishProjectAsync } = publishProject

  /** `onStart` runs before a stopped project is started (e.g. to turn the simulator off). */
  const toggleStatus = useCallback(
    async (onStart?: () => void) => {
      if (!project) return
      const nextStatus = project.status === 'RUNNING' ? 'STOPPED' : 'RUNNING'
      if (nextStatus === 'RUNNING') onStart?.()
      try {
        await updateProjectAsync({ id: project.id, payload: { status: nextStatus } })
        toast.success(
          nextStatus === 'RUNNING' ? t('designerHeader.projectStarted') : t('designerHeader.projectStopped'),
        )
      } catch (error) {
        toast.error(getErrorMessage(error, t('common.error')))
      }
    },
    [project, t, updateProjectAsync],
  )

  // Publishing queues a build; success is reported only once the release is READY.
  const [releaseId, setReleaseId] = useState<string>()
  const notifyBuild = useCallback(
    (release: ProjectRelease) => {
      if (release.status === 'READY') toast.success(t('designer.page.buildReady', { version: release.version }))
      else
        toast.error(
          t('designer.page.buildFailed', {
            version: release.version,
            message: release.buildError ?? t('errors.generic'),
          }),
        )
    },
    [t],
  )
  const build = useReleaseBuild(projectId, releaseId, notifyBuild)

  const publish = useCallback(async () => {
    if (!project) return
    try {
      const published = await publishProjectAsync(project.id)
      setReleaseId(published.release.id)
      toast.info(t('designer.page.publishQueued', { version: published.release.version }))
    } catch (error) {
      toast.error(getErrorMessage(error, t('designer.page.publishError')))
    }
  }, [project, publishProjectAsync, t])

  return {
    project,
    toggleStatus,
    publish,
    statusPending: updateProject.isPending,
    publishPending: publishProject.isPending || build.pending,
  }
}
