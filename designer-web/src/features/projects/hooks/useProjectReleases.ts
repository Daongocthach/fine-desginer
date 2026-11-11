import { useEffect, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { projectKeys } from '../projects.keys'
import {
  activateProjectRelease,
  deleteProjectRelease,
  downloadProjectRelease,
  getProjectRelease,
  listProjectReleases,
  rebuildProjectRelease,
} from '../services'
import type { ProjectRelease } from '../types'
import { isPendingRelease, releasePackageFileName, saveBlob } from '../utils/release.utils'

const BUILD_POLL_MS = 1500

/** Releases of a project, polled while one of them is building. */
export function useProjectReleases(projectId: string | undefined, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: projectKeys.releases(projectId ?? ''),
    queryFn: ({ signal }) => listProjectReleases(projectId ?? '', signal),
    enabled: Boolean(projectId) && enabled,
    refetchInterval: (query) =>
      query.state.data?.some((release) => isPendingRelease(release.status)) ? BUILD_POLL_MS : false,
  })
}

/** One release (build job), polled until its build is READY or FAILED. */
export function useProjectRelease(projectId: string | undefined, releaseId: string | undefined) {
  return useQuery({
    queryKey: projectKeys.release(projectId ?? '', releaseId ?? ''),
    queryFn: ({ signal }) => getProjectRelease(projectId ?? '', releaseId ?? '', signal),
    enabled: Boolean(projectId && releaseId),
    refetchInterval: (query) => (isPendingRelease(query.state.data?.status) ? BUILD_POLL_MS : false),
  })
}

/**
 * Follows a release build and calls `onSettled` once when it ends. When it is
 * READY the project (served version) and its releases are refreshed.
 */
export function useReleaseBuild(
  projectId: string | undefined,
  releaseId: string | undefined,
  onSettled?: (release: ProjectRelease) => void,
) {
  const queryClient = useQueryClient()
  const query = useProjectRelease(projectId, releaseId)
  const release = query.data
  const notified = useRef<string | null>(null)
  const callback = useRef(onSettled)
  useEffect(() => {
    callback.current = onSettled
  }, [onSettled])

  useEffect(() => {
    if (!release || !projectId || isPendingRelease(release.status) || notified.current === release.id) return
    notified.current = release.id
    void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
    void queryClient.invalidateQueries({ queryKey: projectKeys.list() })
    callback.current?.(release)
  }, [projectId, queryClient, release])

  return { release, error: query.error, pending: Boolean(releaseId) && (!release || isPendingRelease(release.status)) }
}

/** Rollback / roll forward: runtime serves the chosen release from now on. */
export function useActivateRelease(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (releaseId: string) => activateProjectRelease(projectId, releaseId),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) }),
        queryClient.invalidateQueries({ queryKey: projectKeys.list() }),
      ]),
  })
}

export function useRebuildRelease(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (releaseId: string) => rebuildProjectRelease(projectId, releaseId),
    onSuccess: (release) => {
      queryClient.setQueryData(projectKeys.release(projectId, release.id), release)
      return queryClient.invalidateQueries({ queryKey: projectKeys.releases(projectId) })
    },
  })
}

/** Deletes a release; the release list is refreshed afterwards. */
export function useDeleteRelease(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (releaseId: string) => deleteProjectRelease(projectId, releaseId),
    onSuccess: (_result, releaseId) => {
      queryClient.removeQueries({ queryKey: projectKeys.release(projectId, releaseId) })
      return queryClient.invalidateQueries({ queryKey: projectKeys.releases(projectId) })
    },
  })
}

/** Downloads the package of a READY release. */
export function useExportRelease(projectId: string, projectCode: string) {
  return useMutation({
    mutationFn: async (release: Pick<ProjectRelease, 'id' | 'version'>) => {
      const blob = await downloadProjectRelease(projectId, release.id)
      saveBlob(blob, releasePackageFileName(projectCode, release.version))
      return release
    },
  })
}
