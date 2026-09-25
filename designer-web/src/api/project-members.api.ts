import type { ProjectMember, ProjectMemberCandidate, ProjectPermission } from '../features/projects/project.types'
import { httpClient } from './http-client'

export const projectMembersApi = {
  list: (projectId: string) => httpClient<ProjectMember[]>(`/projects/${projectId}/members`),
  candidates: (projectId: string, username: string) =>
    httpClient<ProjectMemberCandidate[]>(
      `/projects/${projectId}/members/candidates?username=${encodeURIComponent(username)}`,
    ),
  create: (projectId: string, payload: { userId: string; permission: ProjectPermission }) =>
    httpClient<ProjectMember>(`/projects/${projectId}/members`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (projectId: string, memberId: string, permission: ProjectPermission) =>
    httpClient<ProjectMember>(`/projects/${projectId}/members/${memberId}`, {
      method: 'PATCH',
      body: JSON.stringify({ permission }),
    }),
  remove: (projectId: string, memberId: string) =>
    httpClient<ProjectMember>(`/projects/${projectId}/members/${memberId}`, {
      method: 'DELETE',
    }),
}
