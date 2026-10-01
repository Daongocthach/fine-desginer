import { api } from '@/services/api'
import type { CodeAsset, CodeInput } from '../types'

const base = (projectId: string) => `/projects/${projectId}/code`

export function listProjectCode(projectId: string, signal?: AbortSignal) {
  return api.get<CodeAsset[]>(base(projectId), { signal })
}

export function createProjectCode(projectId: string, input: CodeInput) {
  return api.post<CodeAsset>(base(projectId), input)
}

/** `revision` must be the one last read; the server rejects stale updates. */
export function updateProjectCode(projectId: string, id: string, input: CodeInput & { revision?: number }) {
  return api.patch<CodeAsset>(`${base(projectId)}/${id}`, input)
}

export function deleteProjectCode(projectId: string, id: string) {
  return api.delete<{ id: string }>(`${base(projectId)}/${id}`)
}
