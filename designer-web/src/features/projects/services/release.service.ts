import { api, httpStream } from '@/services/api'
import type { ActivateReleaseResult, ProjectRelease } from '../types'

const releasesPath = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/releases`
const releasePath = (projectId: string, releaseId: string) =>
  `${releasesPath(projectId)}/${encodeURIComponent(releaseId)}`

export function listProjectReleases(projectId: string, signal?: AbortSignal) {
  return api.get<ProjectRelease[]>(releasesPath(projectId), { signal })
}

/** Release with its build status; polled while it is QUEUED or BUILDING. */
export function getProjectRelease(projectId: string, releaseId: string, signal?: AbortSignal) {
  return api.get<ProjectRelease>(releasePath(projectId, releaseId), { signal })
}

/** Rollback / roll forward to a READY release. */
export function activateProjectRelease(projectId: string, releaseId: string) {
  return api.post<ActivateReleaseResult>(`${releasePath(projectId, releaseId)}/activate`)
}

/** Deletes a release that is neither live nor building. */
export function deleteProjectRelease(projectId: string, releaseId: string) {
  return api.delete<{ id: string; version: string; deleted: true }>(releasePath(projectId, releaseId))
}

/** Queues the Runtime build of a LEGACY or FAILED release. */
export function rebuildProjectRelease(projectId: string, releaseId: string) {
  return api.post<ProjectRelease>(`${releasePath(projectId, releaseId)}/build`)
}

/** Project package (ZIP) of a READY release. */
export async function downloadProjectRelease(projectId: string, releaseId: string): Promise<Blob> {
  const response = await httpStream(`${releasePath(projectId, releaseId)}/export`, {
    method: 'GET',
    headers: { Accept: 'application/zip' },
  })
  return response.blob()
}
