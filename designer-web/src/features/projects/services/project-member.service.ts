import { api, withQuery } from '@/services/api'
import type { ProjectMember, ProjectMemberCandidate, ProjectPermission } from '../types'

export function listProjectMembers(projectId: string, signal?: AbortSignal) {
  return api.get<ProjectMember[]>(`/projects/${projectId}/members`, { signal })
}

/** Users that can be added, matched by username. */
export function findMemberCandidates(projectId: string, username: string, signal?: AbortSignal) {
  return api.get<ProjectMemberCandidate[]>(withQuery(`/projects/${projectId}/members/candidates`, { username }), {
    signal,
  })
}

export function addProjectMember(projectId: string, payload: { userId: string; permission: ProjectPermission }) {
  return api.post<ProjectMember>(`/projects/${projectId}/members`, payload)
}

export function updateProjectMember(projectId: string, memberId: string, permission: ProjectPermission) {
  return api.patch<ProjectMember>(`/projects/${projectId}/members/${memberId}`, { permission })
}

export function removeProjectMember(projectId: string, memberId: string) {
  return api.delete<ProjectMember>(`/projects/${projectId}/members/${memberId}`)
}
