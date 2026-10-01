import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '../types'
import { AlarmListWidget, TagTableWidget } from './DataWidgets'
import { IndustrialWidget } from './IndustrialWidgets'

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
})
