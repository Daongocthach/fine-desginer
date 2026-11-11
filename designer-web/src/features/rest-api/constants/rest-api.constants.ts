import type { RestBodyType, RestMethod } from '../types/rest-api.types'

export const REST_METHODS: readonly RestMethod[] = ['GET', 'POST', 'PUT', 'DELETE']

export const REST_BODY_TYPES: readonly RestBodyType[] = ['none', 'raw', 'form-data', 'urlencoded']

/** Badge variant of each method, so the list and the request bar read at a glance. */
export const REST_METHOD_VARIANT: Record<RestMethod, 'active' | 'info' | 'warning' | 'destructive'> = {
  GET: 'active',
  POST: 'warning',
  PUT: 'info',
  DELETE: 'destructive',
}

/** Text colour of each method (semantic tokens), used by the method select. */
export const REST_METHOD_TEXT_CLASS: Record<RestMethod, string> = {
  GET: 'text-success',
  POST: 'text-warning',
  PUT: 'text-info',
  DELETE: 'text-destructive',
}

/** Most lines of "Lưu vào biến" a function can have (server limit). */
export const REST_SAVE_ROWS_MAX = 10
/** Characters of a token shown in the Auth tab, before the ellipsis. */
export const REST_TOKEN_PREVIEW_LENGTH = 8
/** Server limit for headers of one request. */
export const REST_HEADER_LIMIT = 20
/** Longest value a `{{name}}` variable can take in a send. */
export const REST_VAR_VALUE_MAX = 2000
export const REST_DESCRIPTION_MAX = 500
/** Underline tab style of the client dialog: request tabs and response tabs. */
export const REST_TABS_LIST_CLASS = 'shrink-0 justify-start gap-5 border-b border-border px-4'
export const REST_TAB_TRIGGER_CLASS =
  '-mb-px h-10 gap-1.5 rounded-none border-b-2 border-transparent px-0 text-xs text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-foreground'
/** Count pill shown after a tab label (enabled rows, response headers). */
export const REST_TAB_COUNT_CLASS =
  'inline-flex h-4 min-w-4 items-center justify-center rounded-md bg-muted px-1 text-2xs font-medium tabular-nums text-muted-foreground'
