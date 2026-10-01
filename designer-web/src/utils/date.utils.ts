/** Parses ISO dates and `YYYY-MM-DD HH:mm:ss` (which some browsers reject) as local time. */
function parseDate(value: string): Date {
  return new Date(/^\d{4}-\d{2}-\d{2} \d/.test(value) ? value.replace(' ', 'T') : value)
}

/** Date and time of `value` in the given UI language, or `—` when it is not a valid date. */
export function formatDateParts(value: string | null | undefined, locale: string): { date: string; time: string } {
  if (!value) return { date: '—', time: '' }
  const date = parseDate(value)
  if (Number.isNaN(date.getTime())) return { date: '—', time: '' }
  return {
    date: new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric' }).format(date),
    time: new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(date),
  }
}

const RELATIVE_TIME_UNITS: ReadonlyArray<readonly [Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1],
]

/** How long ago (or how far ahead) `value` is, e.g. "4 minutes ago", in the given UI language. */
export function formatRelativeTime(value: string, locale: string, now = Date.now()): string {
  const time = parseDate(value).getTime()
  if (Number.isNaN(time)) return '—'
  const seconds = Math.round((time - now) / 1000)
  const [unit, size] = RELATIVE_TIME_UNITS.find(([, unitSeconds]) => Math.abs(seconds) >= unitSeconds) ?? ['second', 1]
  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(Math.round(seconds / size), unit)
}
