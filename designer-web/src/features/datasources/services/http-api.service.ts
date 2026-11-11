import { api } from '@/services/api'

/** Methods of a saved HTTP API. Tags read with GET or POST only; PUT and DELETE are REST client functions. */
export type HttpApiMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'

/** Body kinds stored with a saved HTTP API. A REST request with no body is stored as `raw` with a null body. */
export type HttpApiBodyType = 'raw' | 'form-data' | 'urlencoded'

/** One text field of a `form-data` or `urlencoded` body. Disabled fields are kept but not sent. */
export interface HttpApiFormField {
  key: string
  value: string
  enabled: boolean
}

/** Auth of a saved HTTP API: `bearer` sends the token of an internal variable as `Authorization: Bearer`. */
export interface HttpApiAuth {
  type: 'none' | 'bearer'
  /** Internal variable that holds the access token. */
  variable?: string
  /** Saved function called when there is no token yet, or the server answers 401. */
  loginFunction?: string
  /** Saved function tried before `loginFunction` on a 401. */
  refreshFunction?: string
}

/** Copies the value at `path` of a JSON response into an internal variable, after each successful call. */
export interface HttpApiSaveToVariable {
  path: string
  variable: string
}

export interface HttpApiConfig {
  url: string
  method: HttpApiMethod
  headers: Record<string, string>
  body: string | null
  /** Missing in datasources saved before body kinds existed: read as `raw`. */
  bodyType?: HttpApiBodyType
  formFields?: HttpApiFormField[]
  rowsPath: string
  keyColumn: string | null
  pollIntervalMs: number
  /** Shown in the REST API tab; set by the REST client, kept when a tag saves the connection. */
  description?: string
  /** Missing in datasources saved before auth existed: read as `none`. */
  auth?: HttpApiAuth
  /** Missing in datasources saved before it existed: read as none. */
  saveToVariables?: HttpApiSaveToVariable[]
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
