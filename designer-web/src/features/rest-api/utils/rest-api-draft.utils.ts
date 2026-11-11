import type { Datasource } from '@/features/datasources/types'
import type { HttpApiBodyType } from '@/features/datasources/services/http-api.service'
import { POLL_INTERVAL_MS } from '@/features/datasources/constants/table-tags.constants'
import { validHttpUrl } from '@/features/datasources/utils/http-api.utils'
import { REST_BODY_TYPES, REST_HEADER_LIMIT, REST_METHODS } from '../constants/rest-api.constants'
import type { RestBodyType, RestDraft, RestMethod, SendHttpApiPayload } from '../types/rest-api.types'
import { enabledRecord, formFieldsOf, rowsFromFormFields, rowsFromRecord, sentFormFields } from './rest-api-row.utils'
import { authFromConfig, authToConfig, saveRowsFromConfig, saveRowsToConfig } from './rest-api-auth.utils'
import { paramsFromUrl } from './rest-api-url.utils'
import { varsForSend, withVarPlaceholders } from './rest-api-vars.utils'

/** Same token rule as the server's header parser. */
const HEADER_NAME_PATTERN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/

export function emptyRestDraft(): RestDraft {
  return {
    name: '',
    description: '',
    method: 'GET',
    url: '',
    params: [],
    headers: [],
    bodyType: 'raw',
    body: '',
    formFields: [],
    auth: { type: 'none' },
    saveToVariables: [],
    vars: {},
  }
}

export function toRestMethod(value: unknown): RestMethod {
  return (REST_METHODS as readonly unknown[]).includes(value) ? (value as RestMethod) : 'GET'
}

/** Unknown or missing kinds read as `raw`, so datasources saved before body kinds keep their body. */
export function toRestBodyType(value: unknown): RestBodyType {
  return (REST_BODY_TYPES as readonly unknown[]).includes(value) ? (value as RestBodyType) : 'raw'
}

/** The kind written to the datasource config: `none` is not stored, so it becomes `raw` (with no body). */
function storedBodyType(bodyType: RestBodyType): HttpApiBodyType {
  return bodyType === 'form-data' || bodyType === 'urlencoded' ? bodyType : 'raw'
}

function isFormBody(bodyType: RestBodyType): bodyType is 'form-data' | 'urlencoded' {
  return bodyType === 'form-data' || bodyType === 'urlencoded'
}

function recordOf(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

/** The editable draft of a saved function. */
export function draftFromDatasource(datasource: Datasource): RestDraft {
  const config = datasource.config ?? {}
  const url = typeof config.url === 'string' ? config.url : ''
  return {
    name: datasource.name,
    description: typeof config.description === 'string' ? config.description : '',
    method: toRestMethod(config.method),
    url,
    params: paramsFromUrl(url),
    headers: rowsFromRecord(recordOf(config.headers)),
    bodyType: toRestBodyType(config.bodyType),
    body: typeof config.body === 'string' ? config.body : '',
    formFields: rowsFromFormFields(config.formFields),
    auth: authFromConfig(config.auth),
    saveToVariables: saveRowsFromConfig(config.saveToVariables),
    vars: {},
  }
}

/** Fields of a draft that a save writes; test values are left out. Used to tell whether the draft changed. */
export function persistedSnapshot(draft: RestDraft): string {
  return JSON.stringify({
    name: draft.name.trim(),
    description: draft.description.trim(),
    method: draft.method,
    url: draft.url.trim(),
    headers: draft.headers,
    bodyType: draft.bodyType,
    body: draft.body,
    formFields: draft.formFields,
    auth: authToConfig(draft.auth),
    saveToVariables: saveRowsToConfig(draft.saveToVariables),
  })
}

/**
 * Datasource config of a draft. `previous` keeps the keys the REST client does
 * not edit (tag settings such as rowsPath), so saving a request never resets them.
 */
export function draftHttpConfig(draft: RestDraft, previous?: Record<string, unknown> | null): Record<string, unknown> {
  const sendsBody = draft.method !== 'GET'
  const bodyType = storedBodyType(draft.bodyType)
  return {
    ...previous,
    url: draft.url.trim(),
    method: draft.method,
    headers: enabledRecord(draft.headers),
    bodyType,
    body: sendsBody && bodyType === 'raw' && draft.bodyType !== 'none' && draft.body.trim() ? draft.body : null,
    formFields: isFormBody(draft.bodyType) ? formFieldsOf(draft.formFields) : [],
    auth: authToConfig(draft.auth),
    saveToVariables: saveRowsToConfig(draft.saveToVariables),
    rowsPath: typeof previous?.rowsPath === 'string' ? previous.rowsPath : '',
    keyColumn: typeof previous?.keyColumn === 'string' ? previous.keyColumn : null,
    pollIntervalMs: typeof previous?.pollIntervalMs === 'number' ? previous.pollIntervalMs : POLL_INTERVAL_MS.default,
    description: draft.description.trim(),
  }
}

/** Body of a send: GET never carries a body; the variables get their test values. */
export function draftSendPayload(draft: RestDraft, names: readonly string[]): SendHttpApiPayload {
  const sends = draft.method !== 'GET'
  const bodyType = storedBodyType(draft.bodyType)
  return {
    url: draft.url.trim(),
    method: draft.method,
    headers: enabledRecord(draft.headers),
    bodyType,
    body: sends && bodyType === 'raw' && draft.bodyType !== 'none' && draft.body.length > 0 ? draft.body : null,
    ...(sends && isFormBody(draft.bodyType) ? { formFields: sentFormFields(draft.formFields) } : {}),
    auth: authToConfig(draft.auth),
    saveToVariables: saveRowsToConfig(draft.saveToVariables),
    vars: names.length > 0 ? varsForSend(names, draft.vars) : undefined,
  }
}

/** URL check on the draft: variables are replaced first, since `{{x}}` is not a valid host character. */
export function isDraftUrlValid(url: string): boolean {
  return validHttpUrl(withVarPlaceholders(url.trim()))
}

/** True when the server would refuse the headers: a bad name, a line break, or too many. */
export function hasInvalidHeaders(headers: RestDraft['headers']): boolean {
  const enabled = headers.filter((row) => row.enabled && row.key.trim())
  if (enabled.length > REST_HEADER_LIMIT) return true
  return enabled.some((row) => !HEADER_NAME_PATTERN.test(row.key.trim()) || /[\r\n\0]/.test(row.value))
}
