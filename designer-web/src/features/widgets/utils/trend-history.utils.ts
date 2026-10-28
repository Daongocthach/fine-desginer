import type { TagHistoryResponse } from '@/features/monitoring/types/monitoring.types'

/** Time range shown by a trend that browses its history (epoch ms). */
export interface TrendWindow {
  from: number
  to: number
}

export const TREND_RANGE_PRESETS = [
  { key: '1h', ms: 3_600_000 },
  { key: '8h', ms: 8 * 3_600_000 },
  { key: '24h', ms: 24 * 3_600_000 },
  { key: '7d', ms: 7 * 24 * 3_600_000 },
] as const

/** Narrowest window a zoom or a selection may reach. */
export const MIN_TREND_WINDOW_MS = 60_000
/** Points requested for a browsed window: the server reduces longer ranges to this. */
export const TREND_HISTORY_POINTS = 1000

export interface TrendPoint {
  t: number
  values: Record<string, number | undefined>
}

/** The last `ms` before `now`. */
export function presetWindow(ms: number, now: number): TrendWindow {
  return { from: now - ms, to: now }
}

/** Moves the window by half its width; it never passes `now`. */
export function shiftWindow(window: TrendWindow, direction: -1 | 1, now: number): TrendWindow {
  const span = window.to - window.from
  const to = Math.min(now, window.to + (direction * span) / 2)
  return { from: to - span, to }
}

/** Widens (factor > 1) or narrows the window around its centre; it never passes `now`. */
export function zoomWindow(window: TrendWindow, factor: number, now: number): TrendWindow {
  const span = Math.max(MIN_TREND_WINDOW_MS, (window.to - window.from) * factor)
  const centre = (window.from + window.to) / 2
  const to = Math.min(now, centre + span / 2)
  return { from: to - span, to }
}

/** Window between two times picked in any order, at least the minimum width. */
export function selectionWindow(a: number, b: number): TrendWindow {
  const from = Math.min(a, b)
  return { from, to: Math.max(Math.max(a, b), from + MIN_TREND_WINDOW_MS) }
}

/**
 * One point per stored timestamp, each series holding its last value until
 * its next sample. `seriesTags` maps chart series ids to tag ids.
 */
export function mergeHistorySeries(
  response: TagHistoryResponse | undefined,
  seriesTags: ReadonlyArray<readonly [string, string]>,
): TrendPoint[] {
  const series = response?.series ?? []
  if (!series.length) return []
  const byTag = new Map(series.map((item) => [item.tagId, item.points]))
  const times = [...new Set(series.flatMap((item) => item.points.map((point) => point.ts)))].sort((a, b) => a - b)
  const last: Record<string, number | undefined> = {}
  const cursor: Record<string, number> = {}
  return times.map((time) => {
    for (const [seriesId, tagId] of seriesTags) {
      const points = byTag.get(tagId) ?? []
      let index = cursor[seriesId] ?? 0
      while (index < points.length && points[index].ts <= time) {
        const point = points[index]
        last[seriesId] = typeof point.value === 'number' ? point.value : undefined
        index++
      }
      cursor[seriesId] = index
    }
    return { t: time, values: { ...last } }
  })
}

/** Time axis labels: with the date once the range spans most of a day. */
export function trendTimeFormat(spanMs: number, hourMinute: boolean): Intl.DateTimeFormatOptions {
  const time: Intl.DateTimeFormatOptions = hourMinute ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}
  if (spanMs < 20 * 3_600_000) return time
  return { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }
}

const pad = (value: number) => String(value).padStart(2, '0')

/** `YYYY-MM-DD HH:mm:ss.SSS` in local time, readable by spreadsheet apps. */
export function localTimestamp(ms: number): string {
  const d = new Date(ms)
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}`
  )
}

/** Value for `<input type="datetime-local">`. */
export function datetimeLocalValue(ms: number): string {
  return localTimestamp(ms).slice(0, 16).replace(' ', 'T')
}

/** Stored samples as rows `[time, tag, value, unit, quality]`, ordered by time. */
export function historyCsvRows(response: TagHistoryResponse): string[][] {
  return response.series
    .flatMap((series) =>
      series.points.map((point) => ({
        ts: point.ts,
        row: [
          localTimestamp(point.ts),
          series.name,
          point.value === null ? '' : String(point.value),
          series.unit ?? '',
          point.quality,
        ],
      })),
    )
    .sort((a, b) => a.ts - b.ts)
    .map((item) => item.row)
}

/** File name of an export, e.g. `Nhiet-do_2026-10-28_0800_2026-10-28_1600.csv`. */
export function historyFileName(title: string, window: TrendWindow): string {
  const safe =
    title
      .trim()
      .replace(/[\\/:*?"<>|\s]+/g, '-')
      .slice(0, 60) || 'trend'
  const stamp = (ms: number) => localTimestamp(ms).slice(0, 16).replace(/:/g, '').replace(' ', '_')
  return `${safe}_${stamp(window.from)}_${stamp(window.to)}.csv`
}
