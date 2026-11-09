import { describe, expect, it } from 'vitest'
import { parseHttpHeaders, validHttpUrl } from './http-api.utils'

describe('HTTP API fields', () => {
  it('preserves colons inside values and ignores empty lines', () => {
    expect(parseHttpHeaders('X-Url: http://factory/api\n\nAuthorization: Bearer example')).toEqual({
      'X-Url': 'http://factory/api',
      Authorization: 'Bearer example',
    })
  })
  it.each(['bad', 'bad name: a', 'X: a\rb', Array.from({ length: 21 }, (_, index) => `X-${index}: a`).join('\n')])(
    'rejects invalid headers',
    (text) => {
      expect(() => parseHttpHeaders(text)).toThrow()
    },
  )
  it('only accepts absolute HTTP or HTTPS URLs', () => {
    expect(validHttpUrl('https://factory.local/a')).toBe(true)
    expect(validHttpUrl('http://192.168.8.59:5000/a')).toBe(true)
    expect(validHttpUrl('ftp://factory/a')).toBe(false)
    expect(validHttpUrl('/relative')).toBe(false)
  })
})
