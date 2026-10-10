export interface DateTimeFormatPreset {
  value: string
  label: string
}

export const DEFAULT_DATE_TIME_FORMAT = 'HH:mm:ss DD/MM/YYYY'

export const DATE_TIME_FORMAT_PRESETS: DateTimeFormatPreset[] = [
  { value: 'HH:mm:ss DD/MM/YYYY', label: 'HH:mm:ss DD/MM/YYYY' },
  { value: 'DD/MM/YYYY HH:mm:ss', label: 'DD/MM/YYYY HH:mm:ss' },
  { value: 'YYYY-MM-DD HH:mm:ss', label: 'YYYY-MM-DD HH:mm:ss' },
  { value: 'HH:mm:ss', label: 'HH:mm:ss' },
  { value: 'HH:mm', label: 'HH:mm' },
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY' },
  { value: 'DD/MM/YY', label: 'DD/MM/YY' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
  { value: 'hh:mm:ss A DD/MM/YYYY', label: 'hh:mm:ss A DD/MM/YYYY' },
  { value: 'hh:mm:ss A', label: 'hh:mm:ss A' },
  { value: 'stacked', label: 'stacked' },
  { value: 'custom', label: 'custom' },
]

/**
 * Parses a flexible date input into a valid Date object or null if invalid.
 */
export function parseDateInput(value: unknown): Date | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return null
    // If value is in seconds (e.g. UNIX epoch < 100 billion), convert to ms
    const ms = value < 100_000_000_000 ? value * 1000 : value
    const date = new Date(ms)
    return Number.isNaN(date.getTime()) ? null : date
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return null
    // If string is purely digits, parse as timestamp number
    if (/^\d+$/.test(trimmed)) {
      const num = Number(trimmed)
      const ms = num < 100_000_000_000 ? num * 1000 : num
      const date = new Date(ms)
      return Number.isNaN(date.getTime()) ? null : date
    }
    // Handle YYYY-MM-DD HH:mm:ss
    const normalized = /^\d{4}-\d{2}-\d{2} \d/.test(trimmed) ? trimmed.replace(' ', 'T') : trimmed
    const date = new Date(normalized)
    return Number.isNaN(date.getTime()) ? null : date
  }
  return null
}

const TOKEN_REGEX = /YYYY|yyyy|YY|yy|MM|M|DD|dd|D|d|HH|H|hh|h|mm|m|ss|s|A|a/g

/**
 * Formats a Date object using format tokens.
 *
 * Supported tokens:
 * - YYYY / yyyy: 4-digit year (e.g. 2026)
 * - YY / yy: 2-digit year (e.g. 26)
 * - MM: 2-digit month (01-12)
 * - M: 1-digit month (1-12)
 * - DD / dd: 2-digit day of month (01-31)
 * - D / d: 1-digit day of month (1-31)
 * - HH: 2-digit 24-hour (00-23)
 * - H: 1-digit 24-hour (0-23)
 * - hh: 2-digit 12-hour (01-12)
 * - h: 1-digit 12-hour (1-12)
 * - mm: 2-digit minute (00-59)
 * - m: 1-digit minute (0-59)
 * - ss: 2-digit second (00-59)
 * - s: 1-digit second (0-59)
 * - A: AM / PM
 * - a: am / pm
 */
export function formatDateTime(dateInput: Date | number | string, pattern = DEFAULT_DATE_TIME_FORMAT): string {
  const date = parseDateInput(dateInput)
  if (!date) {
    return typeof dateInput === 'string' ? dateInput : ''
  }

  const year = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hours24 = date.getHours()
  const hours12 = hours24 % 12 || 12
  const minutes = date.getMinutes()
  const seconds = date.getSeconds()
  const isPM = hours24 >= 12

  return pattern.replace(TOKEN_REGEX, (token) => {
    switch (token) {
      case 'YYYY':
      case 'yyyy':
        return String(year).padStart(4, '0')
      case 'YY':
      case 'yy':
        return String(year % 100).padStart(2, '0')
      case 'MM':
        return String(month).padStart(2, '0')
      case 'M':
        return String(month)
      case 'DD':
      case 'dd':
        return String(day).padStart(2, '0')
      case 'D':
      case 'd':
        return String(day)
      case 'HH':
        return String(hours24).padStart(2, '0')
      case 'H':
        return String(hours24)
      case 'hh':
        return String(hours12).padStart(2, '0')
      case 'h':
        return String(hours12)
      case 'mm':
        return String(minutes).padStart(2, '0')
      case 'm':
        return String(minutes)
      case 'ss':
        return String(seconds).padStart(2, '0')
      case 's':
        return String(seconds)
      case 'A':
        return isPM ? 'PM' : 'AM'
      case 'a':
        return isPM ? 'pm' : 'am'
      default:
        return token
    }
  })
}

export interface ResolveDateOptions {
  value?: unknown
  timeSource?: string
  customTime?: unknown
  timeOffsetMinutes?: number
  now?: number
}

/**
 * Resolves the Date instance to display based on widget config and tag bindings.
 */
export function resolveDisplayDate(options: ResolveDateOptions): Date {
  const { value, timeSource = 'realtime', customTime, timeOffsetMinutes = 0, now = Date.now() } = options

  let baseDate: Date | null = null

  // 1. Tag binding takes highest precedence if provided
  if (value !== undefined && value !== null && value !== '') {
    baseDate = parseDateInput(value)
  }

  // 2. Custom time if mode is custom
  if (!baseDate && timeSource === 'custom' && customTime) {
    baseDate = parseDateInput(customTime)
  }

  // 3. Fallback to realtime now
  if (!baseDate) {
    baseDate = new Date(now)
  }

  // 4. Apply offset if configured
  if (timeOffsetMinutes && Number.isFinite(timeOffsetMinutes)) {
    return new Date(baseDate.getTime() + timeOffsetMinutes * 60_000)
  }

  return baseDate
}
