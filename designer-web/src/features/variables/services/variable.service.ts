import { api, runtimeRequest } from '@/services/api'
import type { RuntimeCredential } from '@/features/runtime/types/runtime.types'
import type { TagValueConsumer, TagWriteResult } from '@/features/tags/types'
import type { ProjectVariable, VariablePayload } from '../types'

const variablesPath = (projectId: string, id?: string) =>
  `/projects/${encodeURIComponent(projectId)}/variables${id ? `/${encodeURIComponent(id)}` : ''}`

export function listProjectVariables(projectId: string, signal?: AbortSignal) {
  return api.get<ProjectVariable[]>(variablesPath(projectId), { signal })
}

export function createProjectVariable(projectId: string, payload: VariablePayload) {
  return api.post<ProjectVariable>(variablesPath(projectId), payload)
}

/** Changing `dataType` resets the value to null. */
export function updateProjectVariable(projectId: string, id: string, payload: Partial<VariablePayload>) {
  return api.patch<ProjectVariable>(variablesPath(projectId, id), payload)
}

export function deleteProjectVariable(projectId: string, id: string) {
  return api.delete<ProjectVariable>(variablesPath(projectId, id))
}

/** Designer preview: writes a variable by name (same designer/runtime rule as tag writes). */
export function writeProjectVariable(
  projectId: string,
  payload: { name: string; value: unknown; consumer: TagValueConsumer },
) {
  return api.post<TagWriteResult>(`/projects/${encodeURIComponent(projectId)}/tag-values/variables`, payload)
}

/** Runtime: writes a variable by name; refused once `releaseId` is not the active release. */
export function writeRuntimeVariable(
  projectId: string,
  credential: RuntimeCredential,
  payload: { name: string; value: unknown },
  releaseId?: string,
) {
  return runtimeRequest<TagWriteResult>(projectId, '/tag-values/variables', {
    credential,
    method: 'POST',
    body: { ...payload, consumer: 'runtime', ...(releaseId ? { releaseId } : {}) },
  })
}

/** Value of a variable read by name (scripts: `ctx.getVar`). */
export interface VariableReadResult {
  name: string
  tagId: string
  value: unknown
  quality?: string
  timestamp?: string
}

/** Designer preview: reads a variable by name. */
export function readProjectVariable(projectId: string, payload: { name: string; consumer: TagValueConsumer }) {
  return api.post<VariableReadResult>(`/projects/${encodeURIComponent(projectId)}/tag-values/variables/read`, payload)
}

/** Runtime: reads a variable by name. */
export function readRuntimeVariable(projectId: string, credential: RuntimeCredential, name: string) {
  return runtimeRequest<VariableReadResult>(projectId, '/tag-values/variables/read', {
    credential,
    method: 'POST',
    body: { name },
  })
}
