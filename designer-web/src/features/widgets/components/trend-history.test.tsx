import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MonitoringSourceContext } from '@/features/monitoring/hooks/useMonitoring'
import type { MonitoringSource, TagHistoryQuery } from '@/features/monitoring/types/monitoring.types'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '../types'
import { LineChartWidget } from './LineChartWidget'

function trend(config: Record<string, unknown> = {}): DesignerWidget {
  return {
    id: 'trend',
    type: 'REALTIME_TREND',
    x: 0,
    y: 0,
    width: 400,
    height: 250,
    rotation: 0,
    zIndex: 0,
    config: { series: [{ id: 'a', name: 'A', color: '#ff0000', tagId: 'tag-a' }], ...config },
  }
}

function sourceWith(history: (query: TagHistoryQuery) => number[]): MonitoringSource & { calls: TagHistoryQuery[] } {
  const calls: TagHistoryQuery[] = []
  return {
    key: 'test',
    calls,
    history: vi.fn(async (_projectId: string, query: TagHistoryQuery) => {
      calls.push(query)
      const from = Date.parse(query.from)
      return {
        from: query.from,
        to: query.to ?? '',
        series: [
          {
            tagId: 'tag-a',
            name: 'A',
            unit: null,
            historyEnabled: true,
            aggregated: false,
            truncated: false,
            points: history(query).map((value, index) => ({ ts: from + index * 1000, value, quality: 'GOOD' })),
          },
        ],
      }
    }),
  }
}

function renderTrend(source: MonitoringSource, config: Record<string, unknown> = {}) {
  return renderWithProviders(
    <MonitoringSourceContext.Provider value={source}>
      <LineChartWidget widget={trend(config)} values={{}} runtime projectId="p1" />
    </MonitoringSourceContext.Provider>,
  )
}

describe('trend history browser', () => {
  it('shows the toolbar for trends that load history', () => {
    const { container } = renderTrend(
      sourceWith(() => [1, 2]),
      { historyMinutes: 60 },
    )
    expect(container.querySelector('[data-trend-history-toolbar]')).not.toBeNull()
  })

  it('hides the toolbar when turned off or outside the runtime', () => {
    const source = sourceWith(() => [1])
    const { container } = renderTrend(source, { historyMinutes: 60, historyNavigator: false })
    expect(container.querySelector('[data-trend-history-toolbar]')).toBeNull()
    const design = renderWithProviders(
      <LineChartWidget widget={trend({ historyMinutes: 60 })} values={{}} projectId="p1" />,
    )
    expect(design.container.querySelector('[data-trend-history-toolbar]')).toBeNull()
  })

  it('loads the picked range and returns to live values', async () => {
    const source = sourceWith((query) => (query.maxPoints === 1000 && !query.raw ? [5, 6, 7] : [1]))
    const { container } = renderTrend(source, { historyNavigator: true })
    fireEvent.click(screen.getByRole('button', { name: '24h' }))
    await waitFor(() => expect(container.querySelectorAll('rect[height="130"]')).toHaveLength(3))
    const query = source.calls.at(-1)!
    expect(Date.parse(query.to!) - Date.parse(query.from)).toBe(24 * 3_600_000)
    expect(screen.getByRole('button', { name: '24h' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: /Trực tiếp|Live/ }))
    expect(screen.getByRole('button', { name: '24h' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('says so when the range has no stored data', async () => {
    renderTrend(
      sourceWith(() => []),
      { historyNavigator: true },
    )
    fireEvent.click(screen.getByRole('button', { name: '1h' }))
    expect(await screen.findByText(/Không có dữ liệu lưu|No stored data/)).toBeInTheDocument()
  })
})
