import { act, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { DatabaseQueryResult } from '@/features/database-connections/types'
import { renderWithProviders } from '@/test/render'
import { DataTableSourceContext } from '../hooks/useDataTableRows'
import type { DataTableSource, DesignerWidget } from '../types'
import { DataTableWidget } from './DataTableWidget'

const CONNECTION = '00000000-0000-4000-8000-0000000000c1'

function widget(config: Record<string, unknown> = {}): DesignerWidget {
  return {
    id: 'table-1',
    type: 'DATA_TABLE',
    x: 0,
    y: 0,
    width: 600,
    height: 300,
    rotation: 0,
    zIndex: 0,
    config: {
      dataConnectionId: CONNECTION,
      dataQuery: 'SELECT id, name FROM lines',
      dataShowSearch: true,
      ...config,
    },
  }
}

function result(
  rows: Record<string, string | number>[],
  extra: Partial<DatabaseQueryResult> = {},
): DatabaseQueryResult {
  return {
    success: true,
    columns: [
      { key: 'id', name: 'id', type: 'number' },
      { key: 'name', name: 'name', type: 'string' },
    ],
    rows,
    rowCount: rows.length,
    truncated: false,
    durationMs: 2,
    executedAt: '2026-10-07T00:00:00.000Z',
    ...extra,
  }
}

function withSource(source: DataTableSource, children: ReactNode) {
  return <DataTableSourceContext.Provider value={source}>{children}</DataTableSourceContext.Provider>
}

describe('DataTableWidget', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the preview rows on the design canvas without running the query', () => {
    renderWithProviders(
      <DataTableWidget
        widget={widget({
          dataPreview: { columns: result([]).columns, rows: [{ id: 7, name: 'Preview line' }] },
          dataColumns: [{ key: 'name', label: 'Tên dây chuyền', visible: true, align: 'left' }],
        })}
        projectId="project-1"
      />,
    )
    expect(screen.getByText('Preview line')).toBeInTheDocument()
    expect(screen.getByText('Tên dây chuyền')).toBeInTheDocument()
    // `id` is not configured, so it is shown with its own name.
    expect(screen.getByText('id')).toBeInTheDocument()
  })

  it('hides the column header row when dataShowHeader is off', () => {
    const { container } = renderWithProviders(
      <DataTableWidget widget={widget({ dataShowHeader: false })} projectId="project-1" />,
    )
    expect(screen.getByText('Line A')).toBeInTheDocument()
    expect(container.querySelector('thead')).toBeNull()
  })

  it('shows sample rows with a badge before the first run', () => {
    renderWithProviders(<DataTableWidget widget={widget()} projectId="project-1" />)
    expect(screen.getByText('Line A')).toBeInTheDocument()
    expect(screen.getByText('Dữ liệu mẫu')).toBeInTheDocument()
  })

  it('polls at the refresh interval and stops when unmounted', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const fetch = vi.fn().mockResolvedValue(result([{ id: 1, name: 'Line A' }]))
    const { unmount } = renderWithProviders(
      withSource(
        { key: 'test', fetch },
        <DataTableWidget widget={widget({ dataRefreshMs: 5000 })} projectId="project-1" runtime />,
      ),
    )
    expect(await screen.findByText('Line A')).toBeInTheDocument()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith(
      'project-1',
      { widgetId: 'table-1', connectionId: CONNECTION, query: 'SELECT id, name FROM lines', maxRows: 100 },
      expect.any(AbortSignal),
    )
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(fetch).toHaveBeenCalledTimes(2)
    unmount()
    await act(() => vi.advanceTimersByTimeAsync(20000))
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('aborts the running request when unmounted', async () => {
    let signal: AbortSignal | undefined
    const fetch = vi.fn((_projectId: string, _request: unknown, received?: AbortSignal) => {
      signal = received
      return new Promise<DatabaseQueryResult>(() => undefined)
    })
    const { unmount } = renderWithProviders(
      withSource({ key: 'test', fetch }, <DataTableWidget widget={widget()} projectId="project-1" runtime />),
    )
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled())
    unmount()
    expect(signal?.aborted).toBe(true)
  })

  it('keeps the last rows when a refresh fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(result([{ id: 1, name: 'Line A' }]))
      .mockResolvedValueOnce({ ...result([]), success: false, errorCode: 'QUERY_TIMEOUT' })
    renderWithProviders(
      withSource(
        { key: 'test', fetch },
        <DataTableWidget widget={widget({ dataRefreshMs: 5000 })} projectId="project-1" runtime />,
      ),
    )
    expect(await screen.findByText('Line A')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(await screen.findByRole('alert')).toHaveTextContent('Truy vấn chạy quá lâu')
    expect(screen.getByText('Line A')).toBeInTheDocument()
  })

  it('shows the error when the first load fails', async () => {
    const fetch = vi.fn().mockResolvedValue({ ...result([]), success: false, errorCode: 'AUTH_FAILED' })
    renderWithProviders(
      withSource({ key: 'test', fetch }, <DataTableWidget widget={widget()} projectId="project-1" runtime />),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Database từ chối tên đăng nhập hoặc mật khẩu.')
  })

  it('filters and pages the loaded rows', async () => {
    const rows = Array.from({ length: 25 }, (_, index) => ({ id: index + 1, name: `Line ${index + 1}` }))
    const fetch = vi.fn().mockResolvedValue(result(rows))
    renderWithProviders(
      withSource({ key: 'test', fetch }, <DataTableWidget widget={widget()} projectId="project-1" runtime />),
    )
    expect(await screen.findByText('Line 1')).toBeInTheDocument()
    expect(screen.queryByText('Line 11')).not.toBeInTheDocument()
    expect(screen.getByText('1–10 / 25 dòng')).toBeInTheDocument()
    act(() => screen.getByRole('button', { name: 'Trang sau' }).click())
    expect(screen.getByText('Line 11')).toBeInTheDocument()
  })

  it('asks for a connection and query instead of loading', () => {
    const fetch = vi.fn()
    renderWithProviders(
      withSource(
        { key: 'test', fetch },
        <DataTableWidget widget={widget({ dataQuery: '' })} projectId="project-1" runtime />,
      ),
    )
    expect(screen.getByText('Bảng chưa có kết nối hoặc câu truy vấn.')).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })
})
