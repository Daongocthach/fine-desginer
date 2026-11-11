import { api } from '@/services/api'
import type { ScreenGroup, ScreenLayoutPayload } from '../types'

export function listScreenGroups(projectId: string, signal?: AbortSignal) {
  return api.get<ScreenGroup[]>(`/projects/${projectId}/screen-groups`, { signal })
}

export function createScreenGroup(projectId: string, body: { name: string; parentId?: string | null }) {
  return api.post<ScreenGroup>(`/projects/${projectId}/screen-groups`, body)
}

export function updateScreenGroup(projectId: string, groupId: string, body: { name?: string; collapsed?: boolean }) {
  return api.patch<ScreenGroup>(`/projects/${projectId}/screen-groups/${groupId}`, body)
}

export function deleteScreenGroup(projectId: string, groupId: string) {
  return api.delete<{ id: string }>(`/projects/${projectId}/screen-groups/${groupId}`)
}

export function saveScreenLayout(projectId: string, payload: ScreenLayoutPayload) {
  return api.put<{ saved: boolean }>(`/projects/${projectId}/screen-layout`, payload)
}
