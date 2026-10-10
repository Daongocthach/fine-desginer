import { describe, expect, it } from 'vitest'
import { formatDateTime, parseDateInput, resolveDisplayDate, DEFAULT_DATE_TIME_FORMAT } from './date-time-widget.utils'

describe('date-time-widget.utils', () => {
  describe('parseDateInput', () => {
    it('parses valid Date instances', () => {
      const d = new Date(2026, 9, 9, 14, 30, 25)
      expect(parseDateInput(d)).toBe(d)
    })

    it('parses epoch millisecond numbers', () => {
      const ms = 1791534625000
      const res = parseDateInput(ms)
      expect(res).not.toBeNull()
      expect(res?.getTime()).toBe(ms)
    })

    it('parses epoch second numbers', () => {
      const sec = 1791534625
      const res = parseDateInput(sec)
      expect(res).not.toBeNull()
      expect(res?.getTime()).toBe(sec * 1000)
    })

    it('parses ISO date strings and space-separated datetime strings', () => {
      const res1 = parseDateInput('2026-10-09T14:30:25')
      expect(res1).not.toBeNull()
      expect(res1?.getFullYear()).toBe(2026)

      const res2 = parseDateInput('2026-10-09 14:30:25')
      expect(res2).not.toBeNull()
      expect(res2?.getFullYear()).toBe(2026)
    })

    it('returns null for invalid inputs', () => {
      expect(parseDateInput(null)).toBeNull()
      expect(parseDateInput(undefined)).toBeNull()
      expect(parseDateInput('')).toBeNull()
      expect(parseDateInput('invalid-date-string')).toBeNull()
      expect(parseDateInput(NaN)).toBeNull()
    })
  })

  describe('formatDateTime', () => {
    // 2026-10-09 14:05:07
    const testDate = new Date(2026, 9, 9, 14, 5, 7)

    it('formats with default pattern', () => {
      const formatted = formatDateTime(testDate, DEFAULT_DATE_TIME_FORMAT)
      expect(formatted).toBe('14:05:07 09/10/2026')
    })

    it('formats with DD/MM/YYYY HH:mm:ss', () => {
      const formatted = formatDateTime(testDate, 'DD/MM/YYYY HH:mm:ss')
      expect(formatted).toBe('09/10/2026 14:05:07')
    })

    it('formats with YYYY-MM-DD HH:mm:ss', () => {
      const formatted = formatDateTime(testDate, 'YYYY-MM-DD HH:mm:ss')
      expect(formatted).toBe('2026-10-09 14:05:07')
    })

    it('formats 12-hour with AM/PM', () => {
      const formatted = formatDateTime(testDate, 'hh:mm:ss A')
      expect(formatted).toBe('02:05:07 PM')
    })

    it('formats 2-digit year YY', () => {
      const formatted = formatDateTime(testDate, 'DD/MM/YY')
      expect(formatted).toBe('09/10/26')
    })

    it('formats custom token patterns including unpadded tokens', () => {
      const morningDate = new Date(2026, 9, 9, 8, 5, 7)
      const formatted = formatDateTime(morningDate, 'H:m:s D/M/YYYY')
      expect(formatted).toBe('8:5:7 9/10/2026')
    })

    it('handles custom string format gracefully on invalid date', () => {
      expect(formatDateTime('custom-static-text', 'HH:mm')).toBe('custom-static-text')
    })
  })

  describe('resolveDisplayDate', () => {
    it('uses realtime now by default', () => {
      const now = 1791534625000
      const date = resolveDisplayDate({ now })
      expect(date.getTime()).toBe(now)
    })

    it('prefers bound tag value when present', () => {
      const now = 1791534625000
      const boundTime = '2026-12-25T10:00:00'
      const date = resolveDisplayDate({ value: boundTime, now })
      expect(date.getFullYear()).toBe(2026)
      expect(date.getMonth()).toBe(11) // Dec
      expect(date.getDate()).toBe(25)
    })

    it('uses customTime when timeSource is custom', () => {
      const now = 1791534625000
      const customTime = '2026-05-01T08:00:00'
      const date = resolveDisplayDate({ timeSource: 'custom', customTime, now })
      expect(date.getFullYear()).toBe(2026)
      expect(date.getMonth()).toBe(4) // May
      expect(date.getDate()).toBe(1)
    })

    it('applies time offset minutes', () => {
      const now = 1791534625000
      const date = resolveDisplayDate({ now, timeOffsetMinutes: 60 })
      expect(date.getTime()).toBe(now + 60 * 60_000)
    })
  })
})
