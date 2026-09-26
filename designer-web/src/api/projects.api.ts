import type { Project, ProjectPayload, ProjectPublication } from '../features/projects/project.types'
import { httpClient } from './http-client'

export const projectsApi = {
  list: () => httpClient<Project[]>('/projects'),
  get: (id: string) => httpClient<Project>(`/projects/${id}`),
  create: (payload: ProjectPayload) =>
    httpClient<Project>('/projects', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: Partial<ProjectPayload>) =>
    httpClient<Project>(`/projects/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  publish: (id: string) => httpClient<Project>(`/projects/${id}/publish`, { method: 'POST' }),
  publication: (id: string) => httpClient<ProjectPublication>(`/projects/${id}/publication`),
  uploadThumbnail: (id: string, image: File) => {
    const body = new FormData()
    body.append('image', image)
    return httpClient<Project>(`/projects/${id}/thumbnail`, { method: 'POST', body })
  },
  remove: (id: string) => httpClient<Project>(`/projects/${id}`, { method: 'DELETE' }),
}
