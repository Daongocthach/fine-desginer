import { describe, expect, it } from 'vitest'
import type { Datasource } from '@/features/datasources/types'
import type { RestDraft } from '../types/rest-api.types'
import { createRestRow } from './rest-api-row.utils'
import {
  draftFromDatasource,
  draftHttpConfig,
  draftSendPayload,
  emptyRestDraft,
  hasInvalidHeaders,
  isDraftUrlValid,
  persistedSnapshot,
  toRestMethod,
} from './rest-api-draft.utils'
import { filterRestFunctions, isNameTaken, toRestFunctions } from './rest-api-function.utils'
import { createSaveRow } from './rest-api-auth.utils'
import { buildScriptSnippet } from './rest-api-snippet.utils'

function datasource(id: string, name: string, type: string, config: Record<string, unknown> | null): Datasource {
  return { id, projectId: 'p', externalId: id, name, type, config }
}

describe('draft to config', () => {
  it('writes the enabled headers, drops the body of GET, and keeps keys the client does not edit', () => {
    const draft = {
      ...emptyRestDraft(),
      name: 'get_x',
      description: ' desc ',
      method: 'GET' as const,
      url: ' https://x/{{id}} ',
      headers: [createRestRow('Accept', 'json'), createRestRow('Off', 'no', false)],
      body: '{"ignored": true}',
    }
    const config = draftHttpConfig(draft, { rowsPath: 'data', keyColumn: 'id', pollIntervalMs: 5000, extra: 1 })
    expect(config).toEqual({
      url: 'https://x/{{id}}',
      method: 'GET',
      headers: { Accept: 'json' },
      bodyType: 'raw',
      body: null,
      formFields: [],
      rowsPath: 'data',
      keyColumn: 'id',
      pollIntervalMs: 5000,
      extra: 1,
      description: 'desc',
      auth: { type: 'none' },
      saveToVariables: [],
    })
  })

  it('keeps the body of a PUT request and fills defaults for a new function', () => {
    const draft = { ...emptyRestDraft(), method: 'PUT' as const, url: 'https://x', body: '{"a":1}' }
    const config = draftHttpConfig(draft, null)
    expect(config).toMatchObject({ method: 'PUT', body: '{"a":1}', rowsPath: '', keyColumn: null })
  })

  it('reads a saved function back into the draft', () => {
    const draft = draftFromDatasource(
      datasource('1', 'put_x', 'HTTP_API', {
        url: 'https://x/{{id}}?a=1',
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
        description: 'Update',
      }),
    )
    expect(draft).toMatchObject({ name: 'put_x', method: 'PUT', description: 'Update', body: '{}' })
    expect(draft.params.map((row) => row.key)).toEqual(['a'])
    expect(draft.headers.map((row) => [row.key, row.value])).toEqual([['Content-Type', 'application/json']])
  })
})

describe('send payload', () => {
  it('sends no body for GET and no vars when the request has none', () => {
    const payload = draftSendPayload({ ...emptyRestDraft(), url: 'https://x', body: 'x' }, [])
    expect(payload).toEqual({
      url: 'https://x',
      method: 'GET',
      headers: {},
      bodyType: 'raw',
      body: null,
      auth: { type: 'none' },
      saveToVariables: [],
      vars: undefined,
    })
  })

  it('sends no body and no fields for GET, but saves the form lines', () => {
    const draft = {
      ...emptyRestDraft(),
      method: 'GET' as const,
      url: 'https://x',
      bodyType: 'urlencoded' as const,
      formFields: [createRestRow('a', '1')],
    }
    const payload = draftSendPayload(draft, [])
    expect(payload.body).toBeNull()
    expect(payload.formFields).toBeUndefined()
    expect(draftHttpConfig(draft, null)).toMatchObject({
      body: null,
      bodyType: 'urlencoded',
      formFields: [{ key: 'a', value: '1', enabled: true }],
    })
  })

  it('sends only the enabled form lines with a key, and no body, for form kinds', () => {
    const draft = {
      ...emptyRestDraft(),
      method: 'POST' as const,
      url: 'https://x',
      bodyType: 'form-data' as const,
      body: '{"ignored":true}',
      formFields: [
        createRestRow(' name ', 'Ann'),
        createRestRow('off', 'no', false),
        createRestRow('   ', 'blank key'),
        createRestRow('', ''),
      ],
    }
    expect(draftSendPayload(draft, [])).toMatchObject({
      bodyType: 'form-data',
      body: null,
      formFields: [{ key: 'name', value: 'Ann', enabled: true }],
    })
  })

  it('sends the raw body and no fields for raw, and no body for none', () => {
    const raw = { ...emptyRestDraft(), method: 'POST' as const, url: 'https://x', bodyType: 'raw' as const, body: '{}' }
    expect(draftSendPayload(raw, [])).toMatchObject({ bodyType: 'raw', body: '{}' })
    expect(draftSendPayload(raw, [])).not.toHaveProperty('formFields')
    const none = { ...raw, bodyType: 'none' as const }
    expect(draftSendPayload(none, [])).toMatchObject({ bodyType: 'raw', body: null })
    expect(draftSendPayload(none, [])).not.toHaveProperty('formFields')
  })

  it('sends the variables with their test values', () => {
    const draft = { ...emptyRestDraft(), method: 'DELETE' as const, url: 'https://x/{{id}}', vars: { id: '7' } }
    expect(draftSendPayload(draft, ['id'])).toMatchObject({ method: 'DELETE', vars: { id: '7' } })
  })
})

describe('body kinds', () => {
  const base = { ...emptyRestDraft(), name: 'post_x', method: 'POST' as const, url: 'https://x' }

  it('saves a raw body as text and drops it for the other kinds', () => {
    expect(draftHttpConfig({ ...base, bodyType: 'raw', body: '{"a":1}' }, null)).toMatchObject({
      bodyType: 'raw',
      body: '{"a":1}',
      formFields: [],
    })
    expect(draftHttpConfig({ ...base, bodyType: 'form-data', body: '{"a":1}' }, null)).toMatchObject({
      bodyType: 'form-data',
      body: null,
    })
  })

  it('stores none as raw with no body, so it reads back as raw', () => {
    const config = draftHttpConfig({ ...base, bodyType: 'none', body: '{"a":1}' }, null)
    expect(config).toMatchObject({ bodyType: 'raw', body: null, formFields: [] })
    expect(draftFromDatasource(datasource('1', 'post_x', 'HTTP_API', config)).bodyType).toBe('raw')
  })

  it('keeps disabled form lines when saving, and drops only the blank keys', () => {
    const config = draftHttpConfig(
      {
        ...base,
        bodyType: 'urlencoded',
        formFields: [createRestRow('a', '1'), createRestRow('b', '2', false), createRestRow(' ', 'x')],
      },
      null,
    )
    expect(config.formFields).toEqual([
      { key: 'a', value: '1', enabled: true },
      { key: 'b', value: '2', enabled: false },
    ])
  })

  it('round-trips each body kind through the saved config', () => {
    const kinds = ['none', 'raw', 'form-data', 'urlencoded'] as const
    for (const bodyType of kinds) {
      const draft: RestDraft = {
        ...base,
        bodyType,
        body: bodyType === 'raw' ? '{"a":1}' : '',
        formFields:
          bodyType === 'form-data' || bodyType === 'urlencoded'
            ? [createRestRow('name', 'Ann'), createRestRow('off', 'x', false)]
            : [],
      }
      const config = draftHttpConfig(draft, null)
      const back = draftFromDatasource(datasource('1', 'post_x', 'HTTP_API', config))
      const expectedType = bodyType === 'none' ? 'raw' : bodyType
      expect(back.bodyType).toBe(expectedType)
      expect(back.formFields.map((row) => [row.key, row.value, row.enabled])).toEqual(
        bodyType === 'form-data' || bodyType === 'urlencoded'
          ? [
              ['name', 'Ann', true],
              ['off', 'x', false],
            ]
          : [],
      )
      if (bodyType === 'raw') expect(back.body).toBe('{"a":1}')
    }
  })

  it('reads a datasource saved before body kinds as raw, with its body', () => {
    const draft = draftFromDatasource(
      datasource('1', 'legacy', 'HTTP_API', { url: 'https://x', method: 'POST', headers: {}, body: '{"a":1}' }),
    )
    expect(draft).toMatchObject({ bodyType: 'raw', body: '{"a":1}', formFields: [] })
    expect(draftFromDatasource(datasource('2', 'empty', 'HTTP_API', null)).bodyType).toBe('raw')
  })

  it('changes the saved snapshot when the body kind changes', () => {
    expect(persistedSnapshot({ ...base, bodyType: 'raw' })).not.toBe(
      persistedSnapshot({ ...base, bodyType: 'urlencoded' }),
    )
    expect(persistedSnapshot({ ...base, formFields: [] })).not.toBe(
      persistedSnapshot({ ...base, formFields: [createRestRow('a', '1')] }),
    )
  })
})

describe('validation', () => {
  it('accepts http(s) URLs, including variables, and rejects the rest', () => {
    expect(isDraftUrlValid('https://x/{{id}}')).toBe(true)
    expect(isDraftUrlValid('https://{{host}}/x')).toBe(true)
    expect(isDraftUrlValid('ftp://x')).toBe(false)
    expect(isDraftUrlValid('')).toBe(false)
  })

  it('flags header names with bad characters, line breaks, or more than 20 headers', () => {
    expect(hasInvalidHeaders([createRestRow('Bad Name', 'x')])).toBe(true)
    expect(hasInvalidHeaders([createRestRow('X', 'a\nb')])).toBe(true)
    expect(hasInvalidHeaders(Array.from({ length: 21 }, (_, i) => createRestRow(`H${i}`, 'v')))).toBe(true)
    expect(hasInvalidHeaders([createRestRow('Accept', 'json'), createRestRow('Bad Name', 'x', false)])).toBe(false)
  })

  it('reads an unknown method as GET', () => {
    expect(toRestMethod('TRACE')).toBe('GET')
    expect(toRestMethod('PUT')).toBe('PUT')
  })
})

describe('saved functions', () => {
  it('lists only HTTP_API datasources, sorted by name', () => {
    const list = toRestFunctions([
      datasource('1', 'zeta', 'HTTP_API', { url: 'https://z', method: 'POST' }),
      datasource('2', 'db', 'DATABASE_QUERY', null),
      datasource('3', 'alpha', 'HTTP_API', null),
    ])
    expect(list.map((item) => item.name)).toEqual(['alpha', 'zeta'])
    expect(list[1]?.method).toBe('POST')
  })

  it('filters by name or URL and detects a taken name', () => {
    const list = toRestFunctions([datasource('1', 'get_product', 'HTTP_API', { url: 'https://api/products' })])
    expect(filterRestFunctions(list, 'PRODUCTS')).toHaveLength(1)
    expect(filterRestFunctions(list, 'missing')).toHaveLength(0)
    expect(isNameTaken(list, ' get_product ')).toBe(true)
    expect(isNameTaken(list, 'get_product', '1')).toBe(false)
  })
})

describe('script snippet', () => {
  it('calls the function without values when it has no variables', () => {
    expect(buildScriptSnippet('get_product', [], {})).toBe('await ctx.api("get_product")')
  })

  it('passes the test values, typed as numbers, booleans, null or strings', () => {
    expect(
      buildScriptSnippet('update', ['id', 'qty', 'ok', 'name', 'empty'], {
        id: '42',
        qty: '1.5',
        ok: 'true',
        name: 'a"b',
      }),
    ).toBe('await ctx.api("update", { id: 42, qty: 1.5, ok: true, name: "a\\"b", empty: null })')
  })
})

describe('auth and save to variables', () => {
  const bearer = {
    ...emptyRestDraft(),
    name: 'me',
    method: 'GET' as const,
    url: 'https://x/me',
    auth: { type: 'bearer' as const, variable: ' api_token ', loginFunction: 'login', refreshFunction: '' },
    saveToVariables: [createSaveRow(' access_token ', ' api_token '), createSaveRow('', 'blank_path')],
  }

  it('writes the auth and the complete save lines to the config', () => {
    expect(draftHttpConfig(bearer, null)).toMatchObject({
      auth: { type: 'bearer', variable: 'api_token', loginFunction: 'login' },
      saveToVariables: [{ path: 'access_token', variable: 'api_token' }],
    })
    expect(draftHttpConfig(bearer, null).auth).not.toHaveProperty('refreshFunction')
  })

  it('writes only the type for none, but keeps the save lines', () => {
    const config = draftHttpConfig({ ...bearer, auth: { ...bearer.auth, type: 'none' } }, null)
    expect(config.auth).toEqual({ type: 'none' })
    expect(config.saveToVariables).toEqual([{ path: 'access_token', variable: 'api_token' }])
  })

  it('round-trips auth and save lines through the saved config', () => {
    const config = draftHttpConfig(bearer, null)
    const draft = draftFromDatasource(datasource('1', 'me', 'HTTP_API', config))
    expect(draft.auth).toEqual({ type: 'bearer', variable: 'api_token', loginFunction: 'login' })
    expect(draft.saveToVariables.map(({ path, variable }) => [path, variable])).toEqual([['access_token', 'api_token']])
    expect(draftHttpConfig(draft, null)).toEqual(config)
  })

  it('reads a datasource saved before auth existed as no auth and no save lines', () => {
    const draft = draftFromDatasource(datasource('2', 'old', 'HTTP_API', { url: 'https://x', method: 'GET' }))
    expect(draft.auth).toEqual({ type: 'none' })
    expect(draft.saveToVariables).toEqual([])
    expect(
      draftFromDatasource(datasource('3', 'odd', 'HTTP_API', { auth: { type: 'oauth' }, saveToVariables: 'x' })),
    ).toMatchObject({ auth: { type: 'none' }, saveToVariables: [] })
  })

  it('sends the auth and the complete save lines with the request', () => {
    const payload = draftSendPayload(bearer, [])
    expect(payload.auth).toEqual({ type: 'bearer', variable: 'api_token', loginFunction: 'login' })
    expect(payload.saveToVariables).toEqual([{ path: 'access_token', variable: 'api_token' }])
  })

  it('changes the saved snapshot when auth or a save line changes, not when a blank line is added', () => {
    const base = persistedSnapshot(bearer)
    expect(persistedSnapshot({ ...bearer, auth: { ...bearer.auth, loginFunction: 'other' } })).not.toBe(base)
    expect(persistedSnapshot({ ...bearer, auth: { ...bearer.auth, type: 'none' } })).not.toBe(base)
    expect(
      persistedSnapshot({ ...bearer, saveToVariables: [...bearer.saveToVariables, createSaveRow('p', 'v')] }),
    ).not.toBe(base)
    expect(persistedSnapshot({ ...bearer, saveToVariables: [...bearer.saveToVariables, createSaveRow()] })).toBe(base)
  })
})
