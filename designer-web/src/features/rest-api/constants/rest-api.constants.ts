import type { RestMethod } from '../types/rest-api.types'

export const REST_METHODS: readonly RestMethod[] = ['GET', 'POST', 'PUT', 'DELETE']

/** Badge variant of each method, so the list and the request bar read at a glance. */
export const REST_METHOD_VARIANT: Record<RestMethod, 'active' | 'primary' | 'warning' | 'destructive'> = {
  GET: 'active',
  POST: 'warning',
  PUT: 'primary',
  DELETE: 'destructive',
}

/** Server limit for headers of one request. */
export const REST_HEADER_LIMIT = 20
/** Longest value a `{{name}}` variable can take in a send. */
export const REST_VAR_VALUE_MAX = 2000
export const REST_DESCRIPTION_MAX = 500
