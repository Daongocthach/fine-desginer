import { api } from '@/services/api'
import type { ProjectImportCommitPayload, ProjectImportPreview, ProjectImportResult } from '../types'

/** Uploads a project package; the server validates it and returns what will be imported. */
export function inspectProjectImport(file: File) {
  const body = new FormData()
  body.append('file', file)
  return api.post<ProjectImportPreview>('/project-imports', body)
}

/** Creates the new project from an inspected package. */
export function commitProjectImport(importId: string, payload: ProjectImportCommitPayload) {
  return api.post<ProjectImportResult>(`/project-imports/${encodeURIComponent(importId)}/commit`, payload)
}

/** Discards an inspected package that will not be imported. */
export function cancelProjectImport(importId: string) {
  return api.delete<{ id: string; cancelled: true }>(`/project-imports/${encodeURIComponent(importId)}`)
}
