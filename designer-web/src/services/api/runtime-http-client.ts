import i18n from '@/i18n/config'
import { ApiError, isAbortError, toApiError } from './api-error'
import { API_URL } from './http-client'

export interface RuntimeRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
}

export function runtimePath(projectId: string, path = '') {
  return `/runtime/${encodeURIComponent(projectId)}${path}`
}

/**
 * Client of the public runtime API (`/runtime/:projectId/...`).
 * Runtime requests are public and unauthenticated.
 */
export async function runtimeRequest<T>(
  projectId: string,
  path: string,
  { method = 'GET', body, signal }: RuntimeRequestOptions = {},
): Promise<T> {
  const headers = new Headers()
  if (body !== undefined) headers.set('Content-Type', 'application/json')

  const init: RequestInit = {
    method,
    signal,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  }

  let response: Response
  try {
    response = await fetch(`${API_URL}${runtimePath(projectId, path)}`, init)
  } catch (error) {
    if (isAbortError(error)) throw error
    throw new ApiError(i18n.t('errors.network'), { code: 'NETWORK_ERROR', cause: error })
  }

  if (!response.ok) {
    throw await toApiError(response, i18n.t('errors.generic'))
  }

  return (response.status === 204 ? null : response.json()) as Promise<T>
}
