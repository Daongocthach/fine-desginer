import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '@/features/widgets/types'
import { MonitoringSourceContext } from '../hooks/useMonitoring'
import type { AlarmEvent, MonitoringSource } from '../types/monitoring.types'
import { ServerAlarmList } from './ServerAlarmList'

const widget: DesignerWidget = {
  id: 'alarms',
  type: 'ALARM_LIST',
  x: 0,
  y: 0,
  width: 600,
  height: 300,
  rotation: 0,
  zIndex: 0,
  config: { source: 'server' },
}

const event: AlarmEvent = {
  id: 'e1',
  alarmId: 'a1',
  tagId: 't1',
  tagName: 'P101_Pressure',
  priority: 1,
  message: 'Pressure high',
  value: 9.5,
  raisedAt: '2026-10-13T08:00:00.000Z',
  clearedAt: null,
  ackedAt: null,
  ackedBy: null,
  state: 'ACTIVE',
}

describe('ServerAlarmList', () => {
  it('shows the alarm engine events and acknowledges them', async () => {
    const acknowledge = vi.fn().mockResolvedValue({ acknowledged: 1 })
    const source: MonitoringSource = { key: 'test', alarms: vi.fn().mockResolvedValue([event]), acknowledge }
    renderWithProviders(
      <MonitoringSourceContext.Provider value={source}>
        <ServerAlarmList widget={widget} projectId="p1" runtime />
      </MonitoringSourceContext.Provider>,
    )
    expect(await screen.findByText('Pressure high')).toBeInTheDocument()
    expect(screen.getByText('P101_Pressure')).toBeInTheDocument()
    const row = screen.getByText('Pressure high').closest('tr')!
    expect(row.className).toContain('hmi-blink')
    fireEvent.click(screen.getAllByRole('button').at(-1)!)
    await waitFor(() => expect(acknowledge).toHaveBeenCalledWith('p1', ['e1']))
  })

  it('shows sample alarms on the design canvas', () => {
    renderWithProviders(<ServerAlarmList widget={widget} projectId="p1" />)
    expect(screen.getAllByRole('row').length).toBeGreaterThan(2)
  })
})
