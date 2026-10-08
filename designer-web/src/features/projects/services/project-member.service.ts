import { api, withQuery } from '@/services/api'
import type {
  AddProjectMemberPayload,
  ProjectMember,
  ProjectMemberCandidate,
  UpdateProjectMemberPayload,
} from '../types'

export function listProjectMembers(projectId: string, signal?: AbortSignal) {
  return api.get<ProjectMember[]>(`/projects/${projectId}/members`, { signal })
}

/** Active users that can be added, optionally filtered by username or display name. */
export function findMemberCandidates(projectId: string, search: string, signal?: AbortSignal) {
  return api.get<ProjectMemberCandidate[]>(withQuery(`/projects/${projectId}/members/candidates`, { search }), {
    signal,
  })
}

export function addProjectMember(projectId: string, payload: AddProjectMemberPayload) {
  return api.post<ProjectMember>(`/projects/${projectId}/members`, payload)
}

export function updateProjectMember(projectId: string, memberId: string, payload: UpdateProjectMemberPayload) {
  return api.patch<ProjectMember>(`/projects/${projectId}/members/${memberId}`, payload)
}

export function removeProjectMember(projectId: string, memberId: string) {
  return api.delete<ProjectMember>(`/projects/${projectId}/members/${memberId}`)
}
