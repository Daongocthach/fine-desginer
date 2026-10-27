import { fireEvent } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '../types'
import { BarChartWidget } from './BarChartWidget'
import { LineChartWidget } from './LineChartWidget'
import { PieChartWidget } from './PieChartWidget'
import { ScatterChartWidget } from './ScatterChartWidget'

function chart(type: string, config: Record<string, unknown> = {}): DesignerWidget {
  return {
    id: 'chart',
    type,
    x: 0,
    y: 0,
    width: 400,
    height: 250,
    rotation: 0,
    zIndex: 0,
    config: {
      series: [
        { id: 'a', name: 'A', color: '#ff0000', tagId: 'tag-a' },
        { id: 'b', name: 'B', color: '#00ff00', tagId: 'tag-b' },
      ],
      ...config,
    },
  }
}
const visibleAndHidden = [
  { id: 'a', name: 'A', color: '#ff0000' },
  { id: 'b', name: 'B', color: '#00ff00', visible: false },
]

describe('chart data regressions', () => {
  it.each(['PIE_CHART', 'DONUT_CHART'])('excludes hidden negative values from %s totals', (type) => {
    const widget = chart(type, { series: visibleAndHidden })
    const { container } = renderWithProviders(<PieChartWidget widget={widget} values={{ a: 30, b: -90 }} runtime />)
    expect(container.querySelectorAll('path')).toHaveLength(1)
    expect(container.querySelector('title')?.textContent).toContain('100.0%')
    expect(container.textContent).not.toContain('không được âm')
  })
  it('updates hovered donut values as tag data changes', () => {
    const widget = chart('DONUT_CHART', { showLegend: false })
    const { container, rerender } = renderWithProviders(
      <PieChartWidget widget={widget} values={{ a: 20, b: 80 }} runtime />,
    )
    fireEvent.mouseEnter(container.querySelector('path')!)
    rerender(<PieChartWidget widget={widget} values={{ a: 50, b: 50 }} runtime />)
    expect(container.querySelector('.text-hmi-accent')?.textContent).toBe('50.0%')
  })
  it('requires both scatter coordinates and accepts zero', () => {
    const widget = chart('SCATTER_CHART')
    const { container, rerender } = renderWithProviders(
      <ScatterChartWidget widget={widget} values={{ a_y: 40 }} runtime />,
    )
    expect(container.querySelectorAll('circle')).toHaveLength(0)
    expect(container.textContent).toContain('Chưa có dữ liệu')
    rerender(<ScatterChartWidget widget={widget} values={{ a_x: 0, a_y: 40, b_y: 20 }} runtime />)
    expect(container.querySelectorAll('circle')).toHaveLength(1)
    expect(container.querySelector('title')?.textContent).toContain('X: 0, Y: 40')
  })
  it.each(['vertical', 'horizontal'])('scales %s stacked bars using totals', (orientation) => {
    const widget = chart('CHART', { chartType: 'bar', orientation, barMode: 'stacked', autoScale: true })
    const { container, rerender } = renderWithProviders(
      <BarChartWidget widget={widget} values={{ a: 60, b: 60 }} runtime />,
    )
    const dimension = orientation === 'vertical' ? 'height' : 'width'
    const totalSize = () =>
      Array.from(container.querySelectorAll('rect')).reduce((sum, bar) => sum + Number(bar.getAttribute(dimension)), 0)
    expect(totalSize()).toBeCloseTo(orientation === 'vertical' ? 30 : 80)
    rerender(<BarChartWidget widget={widget} values={{ a: -60, b: -60 }} runtime />)
    expect(totalSize()).toBeCloseTo(orientation === 'vertical' ? 30 : 80)
  })
  it('excludes hidden series from bar autoscaling', () => {
    const widget = chart('CHART', { chartType: 'bar', autoScale: true, series: visibleAndHidden })
    const { container } = renderWithProviders(<BarChartWidget widget={widget} values={{ a: 20, b: 1000 }} runtime />)
    expect(container.querySelector('rect')).toHaveAttribute('height', '30')
  })
  it('breaks trend lines across loss of all tag data', () => {
    const widget = chart('REALTIME_TREND')
    const { container, rerender } = renderWithProviders(<LineChartWidget widget={widget} values={{ a: 20 }} runtime />)
    rerender(<LineChartWidget widget={widget} values={{ a: undefined }} runtime />)
    rerender(<LineChartWidget widget={widget} values={{ a: 40 }} runtime />)
    expect(container.querySelectorAll('polyline')).toHaveLength(2)
  })
  it('resets history when a series is bound to another tag', () => {
    const widget = chart('REALTIME_TREND', { valueAxis: false })
    const { container, rerender } = renderWithProviders(<LineChartWidget widget={widget} values={{ a: 20 }} runtime />)
    rerender(<LineChartWidget widget={widget} values={{ a: 40 }} runtime />)
    const rebound = chart('REALTIME_TREND', {
      valueAxis: false,
      series: [{ id: 'a', name: 'A', color: '#ff0000', tagId: 'new-tag' }],
    })
    rerender(<LineChartWidget widget={rebound} values={{ a: 40 }} runtime />)
    expect(container.querySelectorAll('circle')).toHaveLength(1)
  })
  it('keeps stacked area coordinates finite when a lower series is missing', () => {
    const widget = chart('AREA_CHART', { areaMode: 'stacked', autoScale: true })
    const { container, rerender } = renderWithProviders(<LineChartWidget widget={widget} values={{ b: 20 }} runtime />)
    rerender(<LineChartWidget widget={widget} values={{ a: 10, b: 30 }} runtime />)
    for (const element of container.querySelectorAll('path, polyline'))
      expect(element.outerHTML).not.toMatch(/NaN|Infinity/)
  })
  it('fills each stacked area above the previous boundary', () => {
    const widget = chart('AREA_CHART', { areaMode: 'stacked', autoScale: true, valueAxis: false })
    const { container } = renderWithProviders(<LineChartWidget widget={widget} values={{ a: 20, b: 30 }} runtime />)
    expect(container.querySelectorAll('path')[1]).toHaveAttribute('d', 'M 200.0,30.0 L 200.0,84.0 Z')
  })
  it('preserves negative stacked area values', () => {
    const widget = chart('AREA_CHART', { areaMode: 'stacked', autoScale: true, valueAxis: false })
    const { container } = renderWithProviders(<LineChartWidget widget={widget} values={{ a: -20, b: -30 }} runtime />)
    expect(container.querySelectorAll('polyline')[0]).toHaveAttribute('points', '200.0,66.0')
    expect(container.querySelectorAll('polyline')[1]).toHaveAttribute('points', '200.0,120.0')
  })
  it('honors the configured scatter Y scale', () => {
    const widget = chart('SCATTER_CHART', { min: 0, max: 200, autoScale: false })
    const { container } = renderWithProviders(
      <ScatterChartWidget widget={widget} values={{ a_x: 50, a_y: 100 }} runtime />,
    )
    expect(container.querySelector('circle')).toHaveAttribute('cy', '20')
  })

  it('updates hovered scatter coordinates after a tag update', () => {
    const widget = chart('SCATTER_CHART')
    const { container, rerender } = renderWithProviders(
      <ScatterChartWidget widget={widget} values={{ a_x: 10, a_y: 20 }} runtime />,
    )
    fireEvent.mouseEnter(container.querySelector('circle')!)
    rerender(<ScatterChartWidget widget={widget} values={{ a_x: 30, a_y: 40 }} runtime />)
    expect(container.querySelector('.text-hmi-border')?.textContent).toContain('X: 30, Y: 40')
  })

  it('honors disabling trend points and shrinking the history limit', () => {
    const widget = chart('REALTIME_TREND', { showPoints: false })
    const { container, rerender } = renderWithProviders(<LineChartWidget widget={widget} values={{ a: 10 }} runtime />)
    rerender(<LineChartWidget widget={widget} values={{ a: 20 }} runtime />)
    rerender(<LineChartWidget widget={widget} values={{ a: 30 }} runtime />)
    expect(container.querySelectorAll('circle')).toHaveLength(0)
    rerender(
      <LineChartWidget widget={{ ...widget, config: { ...widget.config, maxPoints: 2 } }} values={{ a: 30 }} runtime />,
    )
    expect(container.querySelectorAll('rect')).toHaveLength(2)
  })
})
