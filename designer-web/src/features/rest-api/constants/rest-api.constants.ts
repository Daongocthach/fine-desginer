import type { RestBodyType, RestMethod } from '../types/rest-api.types'

export const REST_METHODS: readonly RestMethod[] = ['GET', 'POST', 'PUT', 'DELETE']

export const REST_BODY_TYPES: readonly RestBodyType[] = ['none', 'raw', 'form-data', 'urlencoded']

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
/** Underlined tab style of the client dialog (same as the Modbus manager). */
export const REST_TABS_LIST_CLASS = 'shrink-0 justify-start gap-5 border-b border-border px-3'
export const REST_TAB_TRIGGER_CLASS =
  '-mb-px h-9 border-b-2 border-transparent text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-foreground'
