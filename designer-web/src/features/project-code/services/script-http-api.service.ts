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
