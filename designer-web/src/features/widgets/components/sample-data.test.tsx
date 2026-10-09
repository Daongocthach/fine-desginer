import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '../types'
import { WidgetRenderer } from './WidgetRenderer'

const reading = (value: unknown) => ({ value, quality: 'Good', timestamp: 't', datasourceId: 'd' })

function widgetOf(type: string, config: Record<string, unknown> = {}, bindings: DesignerWidget['bindings'] = []) {
  return { id: type, type, x: 0, y: 0, width: 300, height: 200, rotation: 0, zIndex: 0, config, bindings }
}

const series = (container: HTMLElement) => container.querySelectorAll('polyline, rect')

describe('sample data', () => {
  it.each([
    ['CHART', { chartType: 'bar' }],
    ['CHART', {}],
    ['REALTIME_TREND', {}],
  ])('%s shows no data at runtime without a value', (type, config) => {
    const { container } = renderWithProviders(<WidgetRenderer widget={widgetOf(type, config)} runtime />)
    expect(screen.getByRole('status')).toHaveTextContent('Chưa có dữ liệu')
    expect(series(container)).toHaveLength(0)
    expect(screen.queryByText('Dữ liệu mẫu')).not.toBeInTheDocument()
  })

  it.each(['CHART', 'REALTIME_TREND'])('%s previews sample points in the designer without a badge', (type) => {
    const { container } = renderWithProviders(<WidgetRenderer widget={widgetOf(type, { chartType: 'bar' })} />)
    expect(screen.queryByText('Dữ liệu mẫu')).not.toBeInTheDocument()
    expect(series(container).length).toBeGreaterThan(0)
  })

  it.each(['CHART', 'REALTIME_TREND'])('%s draws the live value at runtime', (type) => {
    const widget = widgetOf(type, {}, [{ property: 'value', tagId: 'v' }])
    const { container } = renderWithProviders(<WidgetRenderer widget={widget} runtime values={{ v: reading(42) }} />)
    expect(screen.queryByText('Chưa có dữ liệu')).not.toBeInTheDocument()
    expect(screen.queryByText('Dữ liệu mẫu')).not.toBeInTheDocument()
    expect(series(container).length).toBeGreaterThan(0)
  })

  it('ALARM_LIST hides sample alarms at runtime', () => {
    renderWithProviders(<WidgetRenderer widget={widgetOf('ALARM_LIST')} runtime />)
    expect(screen.getByRole('status')).toHaveTextContent('Chưa kết nối nguồn cảnh báo')
    expect(screen.queryByText('Nhiệt độ vượt ngưỡng cao')).not.toBeInTheDocument()
  })

  it('ALARM_LIST labels sample alarms in the designer and shows configured rows as is', () => {
    const { unmount } = renderWithProviders(<WidgetRenderer widget={widgetOf('ALARM_LIST')} />)
    expect(screen.getByText('Dữ liệu mẫu')).toBeInTheDocument()
    expect(screen.getByText('Nhiệt độ vượt ngưỡng cao')).toBeInTheDocument()
    unmount()
    const rows = [{ time: '1', level: 'L', source: 'S', message: 'Real alarm' }]
    renderWithProviders(<WidgetRenderer widget={widgetOf('ALARM_LIST', { rows })} runtime />)
    expect(screen.getByText('Real alarm')).toBeInTheDocument()
    expect(screen.queryByText('Dữ liệu mẫu')).not.toBeInTheDocument()
  })

  it('ALARM_INFO labels fallback text as sample data', () => {
    const { unmount } = renderWithProviders(<WidgetRenderer widget={widgetOf('ALARM_INFO')} runtime />)
    expect(screen.getByText('Dữ liệu mẫu')).toBeInTheDocument()
    unmount()
    const widget = widgetOf('ALARM_INFO', { title: 'Lò 1' }, [{ property: 'message', tagId: 'm' }])
    renderWithProviders(<WidgetRenderer widget={widget} runtime values={{ m: reading('Quá nhiệt') }} />)
    expect(screen.getByText('Quá nhiệt')).toBeInTheDocument()
    expect(screen.queryByText('Dữ liệu mẫu')).not.toBeInTheDocument()
  })
})
