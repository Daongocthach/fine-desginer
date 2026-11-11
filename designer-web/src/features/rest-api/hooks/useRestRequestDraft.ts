import { useCallback, useState } from 'react'
import { paramsFromUrl, urlWithParams } from '../utils/rest-api-url.utils'
import type { HttpApiAuth } from '@/features/datasources/services/http-api.service'
import type { RestDraft, RestRow } from '../types/rest-api.types'

/**
 * The draft with its two-way link between URL and Params: typing the URL
 * re-reads the query, and editing a param rewrites the URL.
 */
export function useRestRequestDraft(initial: RestDraft) {
  const [draft, setDraft] = useState<RestDraft>(initial)

  const update = useCallback((patch: Partial<RestDraft>) => setDraft((prev) => ({ ...prev, ...patch })), [])

  const setUrl = useCallback(
    (url: string) => setDraft((prev) => ({ ...prev, url, params: paramsFromUrl(url, prev.params) })),
    [],
  )

  const setParams = useCallback(
    (params: RestRow[]) => setDraft((prev) => ({ ...prev, params, url: urlWithParams(prev.url, params) })),
    [],
  )

  /** Patches the auth of the draft; the other auth fields are kept. */
  const setAuth = useCallback(
    (patch: Partial<HttpApiAuth>) => setDraft((prev) => ({ ...prev, auth: { ...prev.auth, ...patch } })),
    [],
  )

  const setVar = useCallback(
    (name: string, value: string) => setDraft((prev) => ({ ...prev, vars: { ...prev.vars, [name]: value } })),
    [],
  )

  return { draft, setDraft, update, setUrl, setParams, setAuth, setVar }
}
