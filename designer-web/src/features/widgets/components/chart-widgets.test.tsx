import { fireEvent } from '@testing-library/react'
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

function legendItem(container: HTMLElement, seriesId: string): HTMLElement | null {
  return container.querySelector<HTMLElement>(`[data-chart-legend-item="${seriesId}"]`)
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
      // The legend shows names only by default.
      expect(legendItem(container, 's1')?.textContent).toBe('Nhiệt độ 1')
      expect(legendItem(container, 's2')?.textContent).toBe('Nhiệt độ 2')
      expect(legendItem(container, 's3')?.textContent).toBe('Nhiệt độ 3')
      // Line charts show the value (Y) axis by default.
      expect(container.querySelector('[data-chart-value-axis]')?.children.length).toBe(5)

      const polylines = container.querySelectorAll('polyline')
      expect(polylines.length).toBeGreaterThanOrEqual(3)
    })

    it('fills under the lines only with fillArea (or the legacy Area Chart)', () => {
      const areas = (type: string, config: Record<string, unknown>) => {
        const widget = widgetOf(type, config)
        const { container, unmount } = renderWithProviders(
          <LineChartWidget widget={widget} values={{ value: 5 }} runtime />,
        )
        const count = container.querySelectorAll('path[fill-opacity="0.25"]').length
        unmount()
        return count
      }
      expect(areas('REALTIME_TREND', {})).toBe(0)
      expect(areas('REALTIME_TREND', { fillArea: true })).toBeGreaterThan(0)
      expect(areas('AREA_CHART', {})).toBeGreaterThan(0)
    })

    it('hides the value axis when it is turned off', () => {
      const widget = widgetOf('REALTIME_TREND', { valueAxis: false })
      const { container } = renderWithProviders(<LineChartWidget widget={widget} values={{ value: 1 }} runtime />)
      expect(container.querySelector('[data-chart-value-axis]')).toBeNull()
    })

    it('renders with legacy 2-series config (value and value2)', () => {
      const widget = widgetOf('REALTIME_TREND', {
        legendShowValue: true,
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
      expect(legendItem(container, 'series_1')?.textContent).toBe('Inlet40.00')
      expect(legendItem(container, 'series_2')?.textContent).toBe('Outlet60.00')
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

    it('draws a donut (center total) only when innerRadius > 0, or for the legacy Donut type', () => {
      const series = [
        { id: 'c1', name: 'Cat A', color: '#2563eb', staticValue: 40 },
        { id: 'c2', name: 'Cat B', color: '#16a34a', staticValue: 60 },
      ]
      const plain = renderWithProviders(<PieChartWidget widget={widgetOf('PIE_CHART', { series })} runtime />)
      expect(plain.container.textContent).not.toContain('Tổng')
      plain.unmount()
      const donut = renderWithProviders(
        <PieChartWidget widget={widgetOf('PIE_CHART', { series, innerRadius: 50 })} runtime />,
      )
      expect(donut.container.textContent).toContain('Tổng')
      donut.unmount()
      const legacy = renderWithProviders(<PieChartWidget widget={widgetOf('DONUT_CHART', { series })} runtime />)
      expect(legacy.container.textContent).toContain('Tổng')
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

  describe('Legend', () => {
    const oneSeries = [{ id: 's1', name: 'Áp suất', color: '#2563eb' }]

    it('hides the legend of one series by default and shows it when switched on', () => {
      const hidden = renderWithProviders(<LineChartWidget widget={widgetOf('REALTIME_TREND', { series: oneSeries })} />)
      expect(hidden.container.querySelector('[data-chart-legend]')).toBeNull()
      hidden.unmount()

      const shown = renderWithProviders(
        <LineChartWidget widget={widgetOf('REALTIME_TREND', { series: oneSeries, showLegend: true })} />,
      )
      expect(legendItem(shown.container, 's1')?.textContent).toContain('Áp suất')
    })

    it('shows "Series N" for an empty name and keeps the empty name in the config', () => {
      const widget = widgetOf('CHART', {
        chartType: 'bar',
        series: [
          { id: 'a', name: '', color: '#2563eb' },
          { id: 'b', name: '  ', color: '#16a34a' },
        ],
      })
      const { container } = renderWithProviders(<BarChartWidget widget={widget} />)
      expect(legendItem(container, 'a')?.textContent).toContain('Chuỗi 1')
      expect(legendItem(container, 'b')?.textContent).toContain('Chuỗi 2')
    })

    it('applies position, size and colour', () => {
      const widget = widgetOf('REALTIME_TREND', {
        series: oneSeries,
        showLegend: true,
        legendPosition: 'bottom',
        legendFontSize: 15,
        legendColor: '#ff0000',
      })
      const { container } = renderWithProviders(<LineChartWidget widget={widget} />)
      const legend = container.querySelector<HTMLElement>('[data-chart-legend]')
      expect(legend?.style.fontSize).toBe('15px')
      expect(legend?.style.color).toBe('rgb(255, 0, 0)')
      expect(legend?.parentElement?.className).toContain('flex-col-reverse')
    })

    it('toggles a series from the legend at runtime, not in the designer', () => {
      const widget = widgetOf('REALTIME_TREND', {
        series: [
          { id: 's1', name: 'A', color: '#ff0000' },
          { id: 's2', name: 'B', color: '#00ff00' },
        ],
      })
      const design = renderWithProviders(<LineChartWidget widget={widget} />)
      expect(design.container.querySelector('[data-chart-legend] button')).toBeNull()
      design.unmount()

      const live = renderWithProviders(<LineChartWidget widget={widget} values={{ s1: 1, s2: 2 }} runtime />)
      const before = live.container.querySelectorAll('polyline').length
      const button = legendItem(live.container, 's2') as HTMLButtonElement
      expect(button.tagName).toBe('BUTTON')
      fireEvent.click(button)
      expect(legendItem(live.container, 's2')?.getAttribute('aria-pressed')).toBe('false')
      expect(live.container.querySelectorAll('polyline').length).toBeLessThan(before)
    })

    it('keeps a hidden pie slice in the legend so it can be shown again', () => {
      const widget = widgetOf('PIE_CHART', {
        legendShowValue: true,
        series: [
          { id: 'x', name: 'X', color: '#ff0000', staticValue: 60 },
          { id: 'y', name: '', color: '#00ff00', staticValue: 40 },
        ],
      })
      const { container } = renderWithProviders(<PieChartWidget widget={widget} runtime />)
      expect(legendItem(container, 'y')?.textContent).toContain('Lát 2')
      fireEvent.click(legendItem(container, 'x') as HTMLElement)
      expect(legendItem(container, 'x')).not.toBeNull()
      expect(legendItem(container, 'y')?.textContent).toContain('100%')
    })
  })
})
