import { describe, expect, it } from 'vitest'
import { createRestRow } from './rest-api-row.utils'
import { paramsFromUrl, urlWithParams } from './rest-api-url.utils'

describe('paramsFromUrl', () => {
  it('reads the query, decodes it, and keeps variables readable', () => {
    const rows = paramsFromUrl('https://x/items?id={{id}}&q=a%20b&flag')
    expect(rows.map(({ key, value, enabled }) => ({ key, value, enabled }))).toEqual([
      { key: 'id', value: '{{id}}', enabled: true },
      { key: 'q', value: 'a b', enabled: true },
      { key: 'flag', value: '', enabled: true },
    ])
  })

  it('returns no rows for a URL without a query', () => {
    expect(paramsFromUrl('https://x/items')).toEqual([])
  })

  it('keeps the ids of enabled rows in order and moves disabled rows to the end', () => {
    const first = createRestRow('a', '1')
    const disabled = createRestRow('off', '0', false)
    const rows = paramsFromUrl('https://x?a=2&c=3', [first, disabled])
    expect(rows[0]?.id).toBe(first.id)
    expect(rows[0]?.value).toBe('2')
    expect(rows[1]?.key).toBe('c')
    expect(rows[1]?.id).not.toBe(first.id)
    expect(rows[2]).toEqual(disabled)
  })
})

describe('urlWithParams', () => {
  it('writes only enabled rows that have a name, keeping the base and the fragment', () => {
    const url = urlWithParams('https://x/a#top', [
      createRestRow('id', '{{id}}'),
      createRestRow('skip', 'no', false),
      createRestRow('', 'nameless'),
      createRestRow('q', 'a b'),
    ])
    expect(url).toBe('https://x/a?id={{id}}&q=a%20b#top')
  })

  it('drops the question mark when no row is left', () => {
    expect(urlWithParams('https://x/a?', [])).toBe('https://x/a')
  })

  it('round-trips a URL with variables', () => {
    const url = 'https://x/items/{{id}}?name={{ name }}&page=2'
    expect(urlWithParams(url, paramsFromUrl(url))).toBe(url)
  })
})
