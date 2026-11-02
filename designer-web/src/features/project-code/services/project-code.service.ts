import { api } from '@/services/api'
import type { CodeAsset, CodeInput, ProjectStartup } from '../types'

const base = (projectId: string) => `/projects/${projectId}/code`

export function listProjectCode(projectId: string, signal?: AbortSignal) {
  return api.get<CodeAsset[]>(base(projectId), { signal })
}

export function createProjectCode(projectId: string, input: CodeInput) {
  return api.post<CodeAsset>(base(projectId), input)
}

/** `revision` must be the one last read; the server rejects stale updates. */
export function updateProjectCode(
  projectId: string,
  id: string,
  input: CodeInput & { revision?: number; force?: boolean },
) {
  return api.patch<CodeAsset>(`${base(projectId)}/${id}`, input)
}

/** `force` deletes code that widgets, handlers or other scripts still use (409 otherwise). */
export function deleteProjectCode(projectId: string, id: string, force = false) {
  return api.delete<{ id: string }>(`${base(projectId)}/${id}${force ? '?force=true' : ''}`)
}

/** Startup function of the project and its last run on the server. */
export function getProjectStartup(projectId: string, signal?: AbortSignal) {
  return api.get<ProjectStartup>(`${base(projectId)}/startup`, { signal })
}

/** Sets the startup function, or turns it off with nulls; it runs at the next project start. */
export function updateProjectStartup(projectId: string, input: { scriptId: string | null; function: string | null }) {
  return api.put<ProjectStartup>(`${base(projectId)}/startup`, input)
}

/** Runs the startup function again now (409 unless the project is running). */
export function runProjectStartup(projectId: string) {
  return api.post<ProjectStartup>(`${base(projectId)}/startup/run`)
}
