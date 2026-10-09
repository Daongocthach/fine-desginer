import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '../types'
import { AlarmListWidget, TagTableWidget } from './DataWidgets'
import { LineChartWidget } from './LineChartWidget'
import { BarChartWidget } from './BarChartWidget'
import { IndustrialWidget } from './IndustrialWidgets'
import { IconWidget } from './DashboardWidgets'

function widget(type: string, config: Record<string, unknown> = {}): DesignerWidget {
  return { id: 'w1', type, x: 0, y: 0, width: 200, height: 120, rotation: 0, zIndex: 0, config }
}

describe('widget fallback text', () => {
  it('shows translated sample content when a table has no configured rows', () => {
    render(<TagTableWidget widget={widget('TAG_TABLE')} />)
    expect(screen.getByText('Trạng thái máy')).toBeInTheDocument()
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Thiết bị',
      'Trạng thái',
      'Giá trị',
    ])
    expect(screen.getByText('Máy xếp pallet')).toBeInTheDocument()
  })

  it('renders configured status-table columns with static and live tag cells', () => {
    const config = {
      title: 'Lò nung',
      columns: [
        { id: 'c1', label: 'Thiết bị', kind: 'text' },
        { id: 'v1', label: 'Nhiệt độ', kind: 'value' },
        { id: 'v2', label: 'Áp suất', kind: 'value' },
      ],
      rows: [{ id: 'r1', cells: { c1: { text: 'Lò 1' }, v2: { text: 'chưa có' } } }],
    }
    const table: DesignerWidget = {
      ...widget('TAG_TABLE', config),
      bindings: [
        { property: 'cell_r1_v1', tagId: 'tag-temp' },
        { property: 'cell_r1_v2', tagId: 'tag-pressure' },
      ],
    }
    render(
      <TagTableWidget
        widget={table}
        values={{ cell_r1_v1: '850 °C' }}
        tagSnapshot={{ 'tag-temp': { datasourceId: 'ds-1', value: 850, quality: 'bad', timestamp: '' } }}
      />,
    )
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Thiết bị',
      'Nhiệt độ',
      'Áp suất',
    ])
    const [, row] = screen.getAllByRole('row')
    const cells = within(row).getAllByRole('cell')
    // The pressure tag has no reading yet, so its static text is the placeholder.
    expect(cells.map((cell) => cell.textContent)).toEqual(['Lò 1', '850 °C', 'chưa có'])
    // Value columns align right inside the cell's Text box; a bad-quality reading is dimmed.
    expect(cells[1]).toHaveClass('opacity-50')
    expect(cells[1].firstElementChild?.firstElementChild).toHaveStyle({ textAlign: 'right' })
    // Every cell carries its stable key, so the designer can select it.
    expect(cells.map((cell) => cell.getAttribute('data-table-cell'))).toEqual(['b:r1:c1', 'b:r1:v1', 'b:r1:v2'])
    expect(screen.getAllByRole('columnheader')[0]).toHaveAttribute('data-table-cell', 'h:c1')
  })
  it('draws each cell as a Text box with the table defaults and the cell overrides', () => {
    const config = {
      columns: [
        { id: 'c1', label: 'Thiết bị', kind: 'text' },
        { id: 'v1', label: 'Giá trị', kind: 'value', width: 90 },
      ],
      rows: [{ id: 'r1', cells: { c1: { text: 'Lò 1' }, v1: { text: '1' } } }],
      fontSize: 14,
      headerColor: '#123456',
      cellStyles: {
        'b:r1:c1': { fontWeight: 700, color: '#ff0000', align: 'center' },
        'h:v1': { fontStyle: 'italic' },
      },
    }
    render(<TagTableWidget widget={widget('TAG_TABLE', config)} />)
    const [header] = screen.getAllByRole('columnheader')
    expect(header.firstElementChild?.firstElementChild).toHaveStyle({ color: '#123456', fontWeight: '600' })
    const [cell, value] = within(screen.getAllByRole('row')[1]).getAllByRole('cell')
    expect(cell.firstElementChild?.firstElementChild).toHaveStyle({
      color: '#ff0000',
      fontWeight: '700',
      fontSize: '14px',
      textAlign: 'center',
    })
    expect(value.firstElementChild?.firstElementChild).toHaveStyle({ fontWeight: '400', textAlign: 'right' })
    expect(document.querySelectorAll('col')[1]).toHaveStyle({ width: '90px' })
  })

  it('styles body cells by column, cell override and the first matching value rule', () => {
    const config = {
      columns: [
        { id: 'c1', label: 'Thiết bị', kind: 'text' },
        { id: 's1', label: 'Trạng thái', kind: 'text', align: 'center' },
      ],
      rows: [
        { id: 'r1', cells: { c1: { text: 'Bơm 1' }, s1: { text: 'Running' } } },
        { id: 'r2', cells: { c1: { text: 'Bơm 2' }, s1: { text: 'Fault' } } },
      ],
      cellStyles: { 'c:s1': { color: '#334155', fontWeight: 500 }, 'b:r2:s1': { fontStyle: 'italic' } },
      columnRules: { 'c:s1': [{ op: 'eq', value: 'fault', color: '#dc2626', background: '#fee2e2', bold: true }] },
    }
    render(<TagTableWidget widget={widget('TAG_TABLE', config)} />)
    const [, first, second] = screen.getAllByRole('row')
    const running = within(first).getAllByRole('cell')[1]
    const fault = within(second).getAllByRole('cell')[1]
    // Column style and the column alignment.
    expect(running.firstElementChild?.firstElementChild).toHaveStyle({
      color: '#334155',
      fontWeight: '500',
      textAlign: 'center',
    })
    // The matching rule wins over the column style; the cell's own italic stays.
    expect(fault).toHaveStyle({ background: '#fee2e2' })
    expect(fault.firstElementChild?.firstElementChild).toHaveStyle({
      color: '#dc2626',
      fontWeight: '700',
      fontStyle: 'italic',
    })
    // Designer: each header has a column-width handle; the runtime has none.
    expect(document.querySelectorAll('[data-table-col-resize]')).toHaveLength(2)
  })

  it('shows sample rows only in the designer and no width handles at runtime', () => {
    render(<TagTableWidget widget={widget('TAG_TABLE')} runtime />)
    expect(screen.queryByText('Máy xếp pallet')).not.toBeInTheDocument()
    expect(document.querySelectorAll('[data-table-col-resize]')).toHaveLength(0)
  })

  it('keeps reading configured rows by field while the headers are translated', () => {
    const rows = [{ time: '08:00', level: 'LOW', source: 'Line 2', message: 'Configured alarm' }]
    render(<AlarmListWidget widget={widget('ALARM_LIST', { title: 'Line alarms', rows })} />)
    expect(screen.getByText('Line alarms')).toBeInTheDocument()
    const [, row] = screen.getAllByRole('row')
    expect(
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['08:00', 'LOW', 'Line 2', 'Configured alarm'])
  })

  it('translates known equipment states and shows other states as configured', () => {
    const { rerender } = render(<IndustrialWidget widget={widget('MOTOR', { label: 'M1', state: 'running' })} />)
    expect(screen.getByText('Đang chạy')).toBeInTheDocument()
    rerender(<IndustrialWidget widget={widget('MOTOR', { label: 'M1', state: 'TRIP-42' })} />)
    expect(screen.getByText('TRIP-42')).toBeInTheDocument()
  })

  it('supports mini pagination with previous and next page buttons', () => {
    const config = {
      pagingMode: 'pagination',
      pageSize: 2,
      columns: [{ id: 'c1', label: 'Tên', kind: 'text' }],
      rows: [
        { id: 'r1', cells: { c1: { text: 'Row 1' } } },
        { id: 'r2', cells: { c1: { text: 'Row 2' } } },
        { id: 'r3', cells: { c1: { text: 'Row 3' } } },
        { id: 'r4', cells: { c1: { text: 'Row 4' } } },
      ],
    }
    render(<TagTableWidget widget={widget('TAG_TABLE', config)} />)
    expect(screen.getByText('Row 1')).toBeInTheDocument()
    expect(screen.getByText('Row 2')).toBeInTheDocument()
    expect(screen.queryByText('Row 3')).not.toBeInTheDocument()
    expect(screen.getByText('1 / 2 (4 hàng)')).toBeInTheDocument()

    const nextBtn = screen.getByLabelText('Trang sau')
    const prevBtn = screen.getByLabelText('Trang trước')
    expect(prevBtn).toBeDisabled()
    expect(nextBtn).toBeEnabled()

    fireEvent.click(nextBtn)
    expect(screen.queryByText('Row 1')).not.toBeInTheDocument()
    expect(screen.getByText('Row 3')).toBeInTheDocument()
    expect(screen.getByText('Row 4')).toBeInTheDocument()
    expect(screen.getByText('2 / 2 (4 hàng)')).toBeInTheDocument()
    expect(nextBtn).toBeDisabled()
    expect(prevBtn).toBeEnabled()

    fireEvent.click(prevBtn)
    expect(screen.getByText('Row 1')).toBeInTheDocument()
    expect(screen.getByText('1 / 2 (4 hàng)')).toBeInTheDocument()
  })

  it('supports infinite scroll mode and loads more on scroll', () => {
    const config = {
      pagingMode: 'infinite',
      batchSize: 2,
      columns: [{ id: 'c1', label: 'Tên', kind: 'text' }],
      rows: [
        { id: 'r1', cells: { c1: { text: 'Row 1' } } },
        { id: 'r2', cells: { c1: { text: 'Row 2' } } },
        { id: 'r3', cells: { c1: { text: 'Row 3' } } },
        { id: 'r4', cells: { c1: { text: 'Row 4' } } },
      ],
    }
    const { container } = render(<TagTableWidget widget={widget('TAG_TABLE', config)} />)
    expect(screen.getByText('Row 1')).toBeInTheDocument()
    expect(screen.getByText('Row 2')).toBeInTheDocument()
    expect(screen.queryByText('Row 3')).not.toBeInTheDocument()
    expect(screen.getByText('Đang tải thêm...')).toBeInTheDocument()

    const scrollContainer = container.querySelector('.overflow-y-auto')!
    Object.defineProperty(scrollContainer, 'scrollHeight', { value: 500, configurable: true })
    Object.defineProperty(scrollContainer, 'clientHeight', { value: 200, configurable: true })
    Object.defineProperty(scrollContainer, 'scrollTop', { value: 300, configurable: true })
    fireEvent.scroll(scrollContainer)

    expect(screen.getByText('Row 3')).toBeInTheDocument()
    expect(screen.getByText('Row 4')).toBeInTheDocument()
    expect(screen.getByText('Đã hiển thị 4 dòng')).toBeInTheDocument()
  })

  it('renders the chart without a title and with a live status indicator', () => {
    const trendWidget = widget('REALTIME_TREND', { title: 'Áp suất bình', unit: 'bar', min: 0, max: 10 })
    const { rerender } = render(<LineChartWidget widget={trendWidget} value={6.5} />)
    expect(screen.queryByText('Áp suất bình')).not.toBeInTheDocument()
    expect(screen.queryByText('Dữ liệu mẫu')).not.toBeInTheDocument()
    expect(screen.getByText('LIVE')).toBeInTheDocument()

    rerender(
      <LineChartWidget
        widget={{ ...trendWidget, config: { ...trendWidget.config, statusText: 'Đang chạy' } }}
        value={6.5}
      />,
    )
    expect(screen.getByText('Đang chạy')).toBeInTheDocument()
    expect(screen.queryByText('LIVE')).not.toBeInTheDocument()

    rerender(
      <LineChartWidget widget={{ ...trendWidget, config: { ...trendWidget.config, showStatus: false } }} value={6.5} />,
    )
    expect(screen.queryByText('LIVE')).not.toBeInTheDocument()
  })

  it('renders dynamic polyline in BarChartWidget when bound to live values', () => {
    const chart = widget('CHART', { min: 0, max: 100 })
    const { container, rerender } = render(<BarChartWidget widget={chart} />)
    const initialPolyline = container.querySelector('polyline')?.getAttribute('points')
    expect(initialPolyline).toBeTruthy()

    rerender(<BarChartWidget widget={chart} value={80} />)
    const updatedPolyline = container.querySelector('polyline')?.getAttribute('points')
    expect(updatedPolyline).toBeTruthy()
    expect(updatedPolyline).not.toEqual(initialPolyline)
  })
})

describe('ICON colors leaked from the old DB default', () => {
  const tint = (config: Record<string, unknown>) => {
    const { container, unmount } = render(<IconWidget widget={widget('ICON', config)} />)
    const element = container.firstElementChild as HTMLElement
    const result = { background: element.style.backgroundColor, color: element.style.color }
    unmount()
    return result
  }
  const scada = { iconSet: 'scada', symbol: 'pid-centrifugal' }

  it('ignores #f8fafc on SCADA symbols (same as no color)', () => {
    expect(tint({ ...scada, color: '#f8fafc' })).toEqual(tint(scada))
    expect(tint({ ...scada, color: '#F8FAFC' })).toEqual(tint(scada))
    expect(tint(scada).background).toBe('rgb(51, 65, 85)')
  })

  it('keeps other SCADA colors and #f8fafc on Lucide icons', () => {
    expect(tint({ ...scada, color: '#ef4444' }).background).toBe('rgb(239, 68, 68)')
    expect(tint({ iconSet: 'lucide', icon: 'activity', color: '#f8fafc' }).color).toBe('rgb(248, 250, 252)')
  })
})
