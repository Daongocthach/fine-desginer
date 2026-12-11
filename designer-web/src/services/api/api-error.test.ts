import { describe, expect, it, vi } from 'vitest'
import { extractErrorData, toApiError } from './api-error'

describe('Retry-After', () => {
  it.each([
    ['90', 90_000],
    ['0', 0],
    ['invalid', undefined],
    ['-1', undefined],
  ])('parses %s on non-JSON proxy errors', async (header, expected) => {
    const error = await toApiError(
      new Response('<html>limited</html>', {
        status: 429,
        headers: { 'Retry-After': header },
      }),
      'limited',
    )
    expect(error.status).toBe(429)
    expect(error.retryAfterMs).toBe(expected)
  })

  it('parses HTTP dates', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-10-03T00:00:00Z'))
    try {
      const error = await toApiError(
        new Response('{}', {
          status: 503,
          headers: { 'Retry-After': 'Sat, 03 Oct 2026 00:02:00 GMT' },
        }),
        'unavailable',
      )
      expect(error.retryAfterMs).toBe(120_000)
    } finally {
      vi.restoreAllMocks()
    }
  })
})

describe('extractErrorData', () => {
  it('reads structured fields beside a string message', () => {
    const data = extractErrorData({ message: 'in use', code: 'LANGUAGE_IN_USE', usages: [{ event: 'CLICK' }] })
    expect(data.usages).toEqual([{ event: 'CLICK' }])
  })

  it('reads fields nested in the NestJS message object', () => {
    expect(extractErrorData({ message: { message: 'x', importedBy: ['a'] } }).importedBy).toEqual(['a'])
  })
})
