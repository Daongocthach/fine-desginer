import { api } from '@/services/api'

export interface HttpApiConfig {
  url: string
  method: 'GET' | 'POST'
  headers: Record<string, string>
  body: string | null
  rowsPath: string
  keyColumn: string | null
  pollIntervalMs: number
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
