import { api, runtimeRequest } from '@/services/api'

/** Body of the HTTP API call endpoints: 200 with `data`, or `success: false` with a message. */
type HttpApiCallResponse = { success: true; data: unknown } | { success: false; message?: string }

/** `{{name}}` values of a call (`ctx.api(name, vars)`); the server substitutes them. */
export type HttpApiCallVars = Record<string, unknown>

/** Designer (signed in): calls a project HTTP API by its name (`ctx.api` in Test run and preview). */
export async function callProjectHttpApi(projectId: string, name: string, vars?: HttpApiCallVars): Promise<unknown> {
  const response = await api.post<HttpApiCallResponse>(
    `/projects/${encodeURIComponent(projectId)}/datasources/http-api/call`,
    withVars({ name }, vars),
  )
  return unwrapHttpApiResponse(response)
}

/** Runtime (public): calls an HTTP API of the published release by its name (`ctx.api`). */
export async function callRuntimeHttpApi(projectId: string, name: string, vars?: HttpApiCallVars): Promise<unknown> {
  const response = await runtimeRequest<HttpApiCallResponse>(projectId, '/http-api/call', {
    method: 'POST',
    body: withVars({ name }, vars),
  })
  return unwrapHttpApiResponse(response)
}

/** `vars` is sent only when the script passed some, so calls without it keep the old body. */
function withVars(body: { name: string }, vars: HttpApiCallVars | undefined) {
  return vars ? { ...body, vars } : body
}

function unwrapHttpApiResponse(response: HttpApiCallResponse): unknown {
  if (response.success) return response.data
  throw new Error(response.message || 'HTTP API call failed')
}

export interface ScriptFetchOptions {
  method?: string
  headers?: Record<string, string>
  body?: unknown
}

export interface ScriptFetchResult {
  ok: boolean
  status: number
  statusText: string
  headers: Record<string, string>
  body: string
}

export type ScriptFetcher = (url: string, options?: ScriptFetchOptions) => Promise<ScriptFetchResult>

type HttpApiDirectResponse =
  | {
      success: true
      status: number
      statusText: string
      headers: Record<string, string>
      body: string
    }
  | { success: false; message?: string }

function directFetchPayload(url: string, options?: ScriptFetchOptions) {
  const body =
    options?.body === undefined || options?.body === null
      ? undefined
      : typeof options.body === 'string'
        ? options.body
        : JSON.stringify(options.body)
  return {
    url,
    ...(options?.method ? { method: options.method } : {}),
    ...(options?.headers ? { headers: options.headers } : {}),
    ...(body !== undefined ? { body } : {}),
  }
}

function unwrapDirectFetchResponse(response: HttpApiDirectResponse): ScriptFetchResult {
  if (!response.success) throw new Error(response.message || 'HTTP request failed')
  return {
    ok: response.status >= 200 && response.status <= 299,
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
    body: response.body,
  }
}

/** Designer (signed in): proxies an ad-hoc HTTP request through the server (`ctx.fetch` / `fine.fetch`). */
export async function fetchProjectHttp(
  projectId: string,
  url: string,
  options?: ScriptFetchOptions,
): Promise<ScriptFetchResult> {
  const response = await api.post<HttpApiDirectResponse>(
    `/projects/${encodeURIComponent(projectId)}/datasources/http-api/fetch`,
    directFetchPayload(url, options),
  )
  return unwrapDirectFetchResponse(response)
}

/** Runtime (public): proxies an ad-hoc HTTP request of the published release (`ctx.fetch` / `fine.fetch`). */
export async function fetchRuntimeHttp(
  projectId: string,
  url: string,
  options?: ScriptFetchOptions,
): Promise<ScriptFetchResult> {
  const response = await runtimeRequest<HttpApiDirectResponse>(projectId, '/http-api/fetch', {
    method: 'POST',
    body: directFetchPayload(url, options),
  })
  return unwrapDirectFetchResponse(response)
}
