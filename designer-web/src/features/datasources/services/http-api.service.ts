import { api } from '@/services/api'

/** Methods of a saved HTTP API. Tags read with GET or POST only; PUT and DELETE are REST client functions. */
export type HttpApiMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'

export interface HttpApiConfig {
  url: string
  method: HttpApiMethod
  headers: Record<string, string>
  body: string | null
  rowsPath: string
  keyColumn: string | null
  pollIntervalMs: number
  /** Shown in the REST API tab; set by the REST client, kept when a tag saves the connection. */
  description?: string
}
export interface HttpApiPreview {
  success: boolean
  message?: string
  columns: { key: string; name?: string; type: 'number' | 'boolean' | 'string' }[]
  rows: Record<string, unknown>[]
  truncated: boolean
}
export function previewHttpApi(projectId: string, config: HttpApiConfig) {
  const { url, method, headers, body, rowsPath } = config
  return api.post<HttpApiPreview>(`/projects/${projectId}/datasources/http-api/preview`, {
    url,
    method,
    headers,
    body,
    rowsPath,
  })
}
