import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '../types'
import { LineChartWidget } from './LineChartWidget'
import { BarChartWidget } from './BarChartWidget'
import { PieChartWidget } from './PieChartWidget'
import { ScatterChartWidget } from './ScatterChartWidget'

function widgetOf(
  type: string,
  config: Record<string, unknown> = {},
  bindings: DesignerWidget['bindings'] = [],
): DesignerWidget {
  return {
    id: `test_${type}`,
    type,
    x: 0,
    y: 0,
    width: 400,
    height: 250,
    rotation: 0,
    zIndex: 1,
    config,
    bindings,
  }
}

describe('Chart Widget System Upgrades', () => {
  describe('LineChartWidget with multiple series', () => {
    it('renders multiple independent series polylines and legend', () => {
      const widget = widgetOf('REALTIME_TREND', {
        title: 'Multi Series Trend',
        series: [
          { id: 's1', name: 'Nhiệt độ 1', color: '#ff0000', tagId: 't1' },
          { id: 's2', name: 'Nhiệt độ 2', color: '#00ff00', tagId: 't2' },
          { id: 's3', name: 'Nhiệt độ 3', color: '#0000ff', tagId: 't3' },
        ],
      })

      const values = {
        s1: 25,
        s2: 30,
        s3: 35,
      }

      const { container } = renderWithProviders(<LineChartWidget widget={widget} values={values} runtime />)

      expect(container.textContent).not.toContain('Multi Series Trend')
      expect(container.textContent).toContain('Nhiệt độ 1')
      expect(container.textContent).toContain('Nhiệt độ 2')
      expect(container.textContent).toContain('Nhiệt độ 3')
      expect(container.textContent).toContain('(25)')
      expect(container.textContent).toContain('(30)')
      expect(container.textContent).toContain('(35)')

      const polylines = container.querySelectorAll('polyline')
      expect(polylines.length).toBeGreaterThanOrEqual(3)
    })

    it('renders with legacy 2-series config (value and value2)', () => {
      const widget = widgetOf('REALTIME_TREND', {
        lines: [
          { label: 'Inlet', color: '#2563eb' },
          { label: 'Outlet', color: '#16a34a' },
        ],
      })

      const values = {
        value: 40,
        value2: 60,
      }

      const { container } = renderWithProviders(<LineChartWidget widget={widget} values={values} runtime />)

      expect(container.textContent).toContain('Inlet')
      expect(container.textContent).toContain('Outlet')
      expect(container.textContent).toContain('(40)')
      expect(container.textContent).toContain('(60)')
    })
  })

  describe('BarChartWidget with grouped and stacked bars', () => {
    it('renders multiple bars for multiple series', () => {
      const widget = widgetOf('CHART', {
        title: 'Power Usage',
        chartType: 'bar',
        barMode: 'grouped',
        series: [
          { id: 'p1', name: 'Line 1', color: '#f59e0b', tagId: 'tag1' },
          { id: 'p2', name: 'Line 2', color: '#ef4444', tagId: 'tag2' },
        ],
      })

      const values = {
        p1: 50,
        p2: 80,
      }

      const { container } = renderWithProviders(<BarChartWidget widget={widget} values={values} runtime />)

      expect(container.textContent).not.toContain('Power Usage')
      expect(container.textContent).toContain('Line 1')
      expect(container.textContent).toContain('Line 2')
      const rects = container.querySelectorAll('rect')
      expect(rects.length).toBeGreaterThanOrEqual(2)
    })

    it.each(['vertical', 'horizontal'])('updates one tag in place for %s bars', (orientation) => {
      const widget = widgetOf('CHART', {
        chartType: 'bar',
        orientation,
        series: [{ id: 'p1', name: 'Power', color: '#2563eb', tagId: 'tag1' }],
      })
      const { container, rerender } = renderWithProviders(
        <BarChartWidget widget={widget} values={{ p1: 20 }} runtime />,
      )
      rerender(<BarChartWidget widget={widget} values={{ p1: 75 }} runtime />)
      const bars = container.querySelectorAll('rect')
      expect(bars).toHaveLength(1)
      expect(bars[0].textContent).toContain('Power: 75')
      expect(bars[0]).toHaveAttribute(
        orientation === 'vertical' ? 'height' : 'width',
        orientation === 'vertical' ? '22.5' : '60',
      )

      rerender(<BarChartWidget widget={widget} values={{ p1: undefined }} runtime />)
      expect(container.querySelectorAll('rect')).toHaveLength(0)
      expect(container.textContent).toContain('Chưa có dữ liệu')
    })

    it('renders one sample bar per configured series and keeps their positions when live', () => {
      const widget = widgetOf('CHART', {
        chartType: 'bar',
        series: [
          { id: 'p1', name: 'Power 1', color: '#2563eb', tagId: 'tag1' },
          { id: 'p2', name: 'Power 2', color: '#16a34a', tagId: 'tag2' },
        ],
      })
      const { container, rerender } = renderWithProviders(<BarChartWidget widget={widget} />)
      const positions = Array.from(container.querySelectorAll('rect'), (bar) => bar.getAttribute('x'))
      expect(positions).toHaveLength(2)
      rerender(<BarChartWidget widget={widget} values={{ p1: 30, p2: 60 }} runtime />)
      expect(Array.from(container.querySelectorAll('rect'), (bar) => bar.getAttribute('x'))).toEqual(positions)
      expect(container.querySelectorAll('rect title')[0].textContent).toContain('Power 1: 30')
      expect(container.querySelectorAll('rect title')[1].textContent).toContain('Power 2: 60')
    })

    it('renders only one sample bar for a single tag', () => {
      const { container } = renderWithProviders(<BarChartWidget widget={widgetOf('CHART', { chartType: 'bar' })} />)
      expect(container.querySelectorAll('rect')).toHaveLength(1)
    })

    it('renders horizontal bars properly', () => {
      const widget = widgetOf('CHART', {
        orientation: 'horizontal',
        chartType: 'bar',
        series: [{ id: 'h1', name: 'Horizontal 1', color: '#2563eb' }],
      })

      const { container } = renderWithProviders(<BarChartWidget widget={widget} value={45} runtime />)

      const rects = container.querySelectorAll('rect')
      expect(rects.length).toBeGreaterThanOrEqual(1)
    })
  })

  describe('PieChartWidget & DonutChartWidget', () => {
    it('renders slices and legend for multiple categories', () => {
      const widget = widgetOf('PIE_CHART', {
        title: 'Production Mix',
        series: [
          { id: 'c1', name: 'Cat A', color: '#2563eb', staticValue: 40 },
          { id: 'c2', name: 'Cat B', color: '#16a34a', staticValue: 60 },
        ],
      })

      const { container } = renderWithProviders(<PieChartWidget widget={widget} runtime />)

      expect(container.textContent).not.toContain('Production Mix')
      expect(container.textContent).toContain('Cat A')
      expect(container.textContent).toContain('Cat B')
      const paths = container.querySelectorAll('path')
      expect(paths.length).toBe(2)
    })

    it('displays error notice when total is zero', () => {
      const widget = widgetOf('PIE_CHART', {
        series: [
          { id: 'c1', name: 'Cat A', staticValue: 0 },
          { id: 'c2', name: 'Cat B', staticValue: 0 },
        ],
      })

      const { container } = renderWithProviders(<PieChartWidget widget={widget} runtime />)

      expect(container.textContent).toContain('Tổng giá trị bằng 0')
    })

    it('displays error notice when values are negative', () => {
      const widget = widgetOf('PIE_CHART', {
        series: [
          { id: 'c1', name: 'Cat A', staticValue: -10 },
          { id: 'c2', name: 'Cat B', staticValue: 20 },
        ],
      })

      const { container } = renderWithProviders(<PieChartWidget widget={widget} runtime />)

      expect(container.textContent).toContain('không được âm')
    })
  })

  describe('ScatterChartWidget', () => {
    it('renders scatter points with X and Y values', () => {
      const widget = widgetOf('SCATTER_CHART', {
        title: 'Correlation',
        series: [{ id: 'sc1', name: 'Sensor Pair', color: '#ec4899', xTagId: 'x1', tagId: 'y1' }],
      })

      const values = {
        sc1_x: 25,
        sc1_y: 75,
      }

      const { container } = renderWithProviders(<ScatterChartWidget widget={widget} values={values} runtime />)

      expect(container.textContent).not.toContain('Correlation')
      const circles = container.querySelectorAll('circle')
      expect(circles.length).toBe(1)
    })
  })
})
