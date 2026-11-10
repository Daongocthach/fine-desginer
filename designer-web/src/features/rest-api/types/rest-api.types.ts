import type { Datasource } from '@/features/datasources/types'
import type { HttpApiMethod } from '@/features/datasources/services/http-api.service'

export type RestMethod = HttpApiMethod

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
  body: string
  vars: Record<string, string>
}

export type RestVarValue = string | number | boolean | null

/** Body of `POST /projects/:projectId/datasources/http-api/send`. */
export interface SendHttpApiPayload {
  url: string
  method: RestMethod
  headers: Record<string, string>
  body: string | null
  vars?: Record<string, RestVarValue>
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
