import { describe, expect, it } from 'vitest'
import { createRestRow } from './rest-api-row.utils'
import { draftVarNames, extractVarNames, varsForSend } from './rest-api-vars.utils'
import { emptyRestDraft } from './rest-api-draft.utils'

describe('extractVarNames', () => {
  it('finds names in order, once each, allowing spaces inside the braces', () => {
    expect(extractVarNames(['https://x/{{ id }}/{{name}}?x={{id}}'])).toEqual(['id', 'name'])
  })

  it('ignores text that is not a variable name', () => {
    expect(extractVarNames(['{{1abc}} {{a-b}} {{}} {single}'])).toEqual([])
  })
})

describe('draftVarNames', () => {
  it('reads the URL, enabled header values and the body of a method that sends one', () => {
    const draft = {
      ...emptyRestDraft(),
      method: 'POST' as const,
      url: 'https://x/{{id}}',
      headers: [createRestRow('Auth', 'Bearer {{token}}'), createRestRow('Off', '{{hidden}}', false)],
      body: '{"qty": {{qty}}}',
    }
    expect(draftVarNames(draft)).toEqual(['id', 'token', 'qty'])
  })

  it('reads the keys and values of enabled form lines, for a form body only', () => {
    const form = {
      ...emptyRestDraft(),
      method: 'POST' as const,
      url: 'https://x',
      bodyType: 'form-data' as const,
      body: '{{rawOnly}}',
      formFields: [
        createRestRow('{{ key }}', 'v{{value}}'),
        createRestRow('off', '{{hidden}}', false),
        createRestRow('', '{{blankKey}}'),
      ],
    }
    expect(draftVarNames(form)).toEqual(['key', 'value'])
    expect(draftVarNames({ ...form, bodyType: 'urlencoded' as const })).toEqual(['key', 'value'])
  })

  it('does not read the raw body when the body kind is none or a form', () => {
    const draft = { ...emptyRestDraft(), method: 'PUT' as const, url: 'https://x', body: '{{qty}}' }
    expect(draftVarNames({ ...draft, bodyType: 'none' })).toEqual([])
    expect(draftVarNames({ ...draft, bodyType: 'urlencoded', formFields: [createRestRow('a', '1')] })).toEqual([])
  })

  it('does not read form lines of a GET request', () => {
    const draft = {
      ...emptyRestDraft(),
      method: 'GET' as const,
      url: 'https://x',
      bodyType: 'form-data' as const,
      formFields: [createRestRow('q', '{{term}}')],
    }
    expect(draftVarNames(draft)).toEqual([])
  })

  it('does not read the body of a GET request', () => {
    const draft = { ...emptyRestDraft(), method: 'GET' as const, url: 'https://x', body: '{{qty}}' }
    expect(draftVarNames(draft)).toEqual([])
  })
})

describe('varsForSend', () => {
  it('gives every name its test value, or an empty string when none was typed', () => {
    expect(varsForSend(['id', 'name'], { id: '42' })).toEqual({ id: '42', name: '' })
  })

  it('does not read inherited properties as values', () => {
    expect(varsForSend(['constructor'], {})).toEqual({ constructor: '' })
  })
})
