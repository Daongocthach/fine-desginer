import { api, runtimeRequest } from '@/services/api'

/** Body of the HTTP API call endpoints: 200 with `data`, or `success: false` with a message. */
type HttpApiCallResponse = { success: true; data: unknown } | { success: false; message?: string }

/** Designer (signed in): calls a project HTTP API by its name (`ctx.api` in Test run and preview). */
export async function callProjectHttpApi(projectId: string, name: string): Promise<unknown> {
  const response = await api.post<HttpApiCallResponse>(
    `/projects/${encodeURIComponent(projectId)}/datasources/http-api/call`,
    { name },
  )
  return unwrapHttpApiResponse(response)
}

/** Runtime (public): calls an HTTP API of the published release by its name (`ctx.api`). */
export async function callRuntimeHttpApi(projectId: string, name: string): Promise<unknown> {
  const response = await runtimeRequest<HttpApiCallResponse>(projectId, '/http-api/call', {
    method: 'POST',
    body: { name },
  })
  return unwrapHttpApiResponse(response)
}

function unwrapHttpApiResponse(response: HttpApiCallResponse): unknown {
  if (response.success) return response.data
  throw new Error(response.message || 'HTTP API call failed')
}
