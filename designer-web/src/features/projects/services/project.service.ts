import { api } from '@/services/api'
import type { ProjectWidgetStyle } from '@/features/widgets/types'
import type {
  Project,
  ProjectPayload,
  ProjectPublication,
  ProjectRuntimePortConfig,
  PublishProjectResponse,
} from '../types'

export function listProjects(signal?: AbortSignal) {
  return api.get<Project[]>('/projects', { signal })
}

export function getProject(id: string, signal?: AbortSignal) {
  return api.get<Project>(`/projects/${id}`, { signal })
}

export function createProject(payload: ProjectPayload) {
  return api.post<Project>('/projects', payload)
}

export function updateProject(id: string, payload: Partial<ProjectPayload>) {
  return api.patch<Project>(`/projects/${id}`, payload)
}

/** Replaces the named widget styles (EDIT access; project settings need ADMIN). */
export function updateProjectWidgetStyles(id: string, styles: ProjectWidgetStyle[]) {
  return api.put<Project>(`/projects/${id}/widget-styles`, { styles })
}

/**
 * Snapshots the current design as a new release and queues its Runtime build.
 * `release.status` is QUEUED: runtime keeps the current release until it is READY.
 */
export function publishProject(id: string) {
  return api.post<PublishProjectResponse>(`/projects/${id}/publish`)
}

export function getProjectPublication(id: string, signal?: AbortSignal) {
  return api.get<ProjectPublication>(`/projects/${id}/publication`, { signal })
}

export function uploadProjectThumbnail(id: string, image: File) {
  const body = new FormData()
  body.append('image', image)
  return api.post<Project>(`/projects/${id}/thumbnail`, body)
}

/** Stores a runtime favicon; it applies once saved as the project's runtimeFaviconUrl. */
export function uploadProjectFavicon(id: string, image: File) {
  const body = new FormData()
  body.append('image', image)
  return api.post<{ url: string }>(`/projects/${id}/favicon`, body)
}

/** Archives a stopped project (hidden from the main list) or restores it. */
export function setProjectArchived(id: string, archived: boolean) {
  return api.post<Project>(`/projects/${id}/${archived ? 'archive' : 'restore'}`)
}

export function deleteProject(id: string) {
  return api.delete<Project>(`/projects/${id}`)
}

export function getRuntimePort(projectId: string, signal?: AbortSignal) {
  return api.get<ProjectRuntimePortConfig>(`/projects/${projectId}/runtime-port`, { signal })
}

export function setRuntimePort(projectId: string, port: number | null) {
  return api.put<ProjectRuntimePortConfig>(`/projects/${projectId}/runtime-port`, { port })
}
