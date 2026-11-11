import type { Datasource } from '@/features/datasources/types'
import type {
  HttpApiAuth,
  HttpApiBodyType,
  HttpApiFormField,
  HttpApiMethod,
} from '@/features/datasources/services/http-api.service'

export type RestMethod = HttpApiMethod

/** `none` is the editor's choice only: it is saved as `raw` with a null body. */
export type RestBodyType = 'none' | HttpApiBodyType

/** One line of the Params or Headers table. Disabled lines stay in the table but not in the URL or request. */
export interface RestRow {
  id: string
  key: string
  value: string
  enabled: boolean
}

/** The request being edited. `vars` are test values: used by Send only, never saved with the function. */
export interface RestDraft {
  name: string
  description: string
  method: RestMethod
  url: string
  params: RestRow[]
  headers: RestRow[]
  bodyType: RestBodyType
  body: string
  /** Lines of a `form-data` or `urlencoded` body. */
  formFields: RestRow[]
  /** Auth of the function: `bearer` takes the token from an internal variable. */
  auth: HttpApiAuth
  /** Rows of "Lưu vào biến": a JSON path of the response and the variable it fills. */
  saveToVariables: RestSaveRow[]
  vars: Record<string, string>
}

/** One line of "Lưu vào biến"; the id only serves the table. */
export interface RestSaveRow {
  id: string
  path: string
  variable: string
}

export type RestVarValue = string | number | boolean | null

/** Body of `POST /projects/:projectId/datasources/http-api/send`. */
export interface SendHttpApiPayload {
  url: string
  method: RestMethod
  headers: Record<string, string>
  body: string | null
  bodyType: HttpApiBodyType
  /** Only with `form-data` or `urlencoded`: enabled lines with a key. */
  formFields?: HttpApiFormField[]
  auth: HttpApiAuth
  /** Complete lines only (path and variable both set). */
  saveToVariables: { path: string; variable: string }[]
  vars?: Record<string, RestVarValue>
}

/** Outcome of one "Lưu vào biến" line after a successful call. */
export interface SavedVariableResult {
  variable: string
  ok: boolean
  error?: string
}

/** `success: true` means an HTTP response arrived, whatever its status. */
export type HttpApiSendResult =
  | {
      success: true
      status: number
      statusText: string
      durationMs: number
      headers: Record<string, string>
      body: string
      json?: unknown
      truncated: false
      savedVariables?: SavedVariableResult[]
    }
  | { success: false; message: string; durationMs: number }

/** A saved request: an HTTP_API datasource of the project, called by `ctx.api(name)`. */
export interface RestFunction {
  id: string
  name: string
  description: string
  method: RestMethod
  url: string
  datasource: Datasource
}
