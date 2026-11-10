import { api } from '@/services/api'
import type { HttpApiSendResult, SendHttpApiPayload } from '../types/rest-api.types'

/**
 * Sends a request as typed in the REST client, without saving it. Non-2xx
 * responses come back as results; only network or configuration errors reject.
 */
export function sendHttpApi(projectId: string, payload: SendHttpApiPayload) {
  return api.post<HttpApiSendResult>(`/projects/${projectId}/datasources/http-api/send`, payload)
}
