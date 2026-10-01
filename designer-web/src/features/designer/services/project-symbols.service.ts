import { api } from '@/services/api'
import type { ProjectSymbol, ProjectSymbolInput } from '../types/symbol.types'

const base = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/symbols`

export function listProjectSymbols(projectId: string, signal?: AbortSignal) {
  return api.get<ProjectSymbol[]>(base(projectId), { signal })
}

export function createProjectSymbol(projectId: string, input: ProjectSymbolInput) {
  return api.post<ProjectSymbol>(base(projectId), input)
}

/** `revision` must be the one last read; the server rejects stale updates. */
export function updateProjectSymbol(projectId: string, id: string, input: ProjectSymbolInput & { revision: number }) {
  return api.patch<ProjectSymbol>(`${base(projectId)}/${id}`, input)
}

export function deleteProjectSymbol(projectId: string, id: string) {
  return api.delete<{ id: string }>(`${base(projectId)}/${id}`)
}
