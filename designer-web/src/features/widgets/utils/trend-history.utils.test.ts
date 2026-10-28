import { describe, expect, it } from 'vitest'
import type { TagHistoryResponse } from '@/features/monitoring/types/monitoring.types'
import {
  MIN_TREND_WINDOW_MS,
  historyCsvRows,
  historyFileName,
  localTimestamp,
  mergeHistorySeries,
  presetWindow,
  selectionWindow,
  shiftWindow,
  trendTimeFormat,
  zoomWindow,
} from './trend-history.utils'

const HOUR = 3_600_000
const now = Date.UTC(2026, 9, 28, 12)

function response(series: Array<{ tagId: string; name: string; points: Array<[number, number | string | null]> }>) {
  return {
    from: '',
    to: '',
    series: series.map((item) => ({
      tagId: item.tagId,
      name: item.name,
      unit: 'bar',
      historyEnabled: true,
      aggregated: false,
      truncated: false,
      points: item.points.map(([ts, value]) => ({ ts, value, quality: 'GOOD' })),
    })),
  } satisfies TagHistoryResponse
}

describe('trend history windows', () => {
  it('ends presets now', () => {
    expect(presetWindow(HOUR, now)).toEqual({ from: now - HOUR, to: now })
  })

  it('shifts by half a window and never past now', () => {
    const window = { from: now - 2 * HOUR, to: now - HOUR }
    expect(shiftWindow(window, -1, now)).toEqual({ from: now - 2.5 * HOUR, to: now - 1.5 * HOUR })
    expect(shiftWindow(window, 1, now)).toEqual({ from: now - 1.5 * HOUR, to: now - 0.5 * HOUR })
    expect(shiftWindow({ from: now - HOUR, to: now }, 1, now)).toEqual({ from: now - HOUR, to: now })
  })

  it('zooms around the centre, capped at now and the minimum width', () => {
    expect(zoomWindow({ from: now - 3 * HOUR, to: now - 2 * HOUR }, 2, now)).toEqual({
      from: now - 3.5 * HOUR,
      to: now - 1.5 * HOUR,
    })
    expect(zoomWindow({ from: now - HOUR, to: now }, 2, now)).toEqual({ from: now - 2 * HOUR, to: now })
    const narrow = zoomWindow({ from: now - 1000, to: now }, 0.5, now)
    expect(narrow.to - narrow.from).toBe(MIN_TREND_WINDOW_MS)
  })

  it('orders a selection and widens a tiny one', () => {
    expect(selectionWindow(now, now - HOUR)).toEqual({ from: now - HOUR, to: now })
    expect(selectionWindow(now, now + 10)).toEqual({ from: now, to: now + MIN_TREND_WINDOW_MS })
  })

  it('adds the date to axis labels for long ranges', () => {
    expect(trendTimeFormat(HOUR, false)).toEqual({})
    expect(trendTimeFormat(24 * HOUR, false)).toHaveProperty('day', '2-digit')
  })
})

describe('mergeHistorySeries', () => {
  it('holds each series value until its next sample', () => {
    const data = response([
      {
        tagId: 'tag-a',
        name: 'A',
        points: [
          [1, 10],
          [3, 30],
        ],
      },
      { tagId: 'tag-b', name: 'B', points: [[2, 'Run']] },
    ])
    expect(
      mergeHistorySeries(data, [
        ['a', 'tag-a'],
        ['b', 'tag-b'],
      ]),
    ).toEqual([
      { t: 1, values: { a: 10 } },
      { t: 2, values: { a: 10, b: undefined } },
      { t: 3, values: { a: 30, b: undefined } },
    ])
  })
})

describe('history export', () => {
  it('lists samples of all tags by time', () => {
    const t1 = new Date(2026, 9, 28, 8, 0, 0).getTime()
    const data = response([
      { tagId: 'tag-a', name: 'Pressure', points: [[t1 + 2000, 2.5]] },
      { tagId: 'tag-b', name: 'State', points: [[t1, null]] },
    ])
    expect(historyCsvRows(data)).toEqual([
      ['2026-10-28 08:00:00.000', 'State', '', 'bar', 'GOOD'],
      ['2026-10-28 08:00:02.000', 'Pressure', '2.5', 'bar', 'GOOD'],
    ])
  })

  it('names the file after the chart and range', () => {
    const from = new Date(2026, 9, 28, 8, 0).getTime()
    expect(localTimestamp(from)).toBe('2026-10-28 08:00:00.000')
    expect(historyFileName('Áp suất / bồn 1', { from, to: from + 8 * HOUR })).toBe(
      'Áp-suất-bồn-1_2026-10-28_0800_2026-10-28_1600.csv',
    )
  })
})
