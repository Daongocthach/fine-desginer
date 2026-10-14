import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '../types'
import { GaugeWidget } from './GaugeWidget'
import { WidgetRenderer } from './WidgetRenderer'

const widget: DesignerWidget = {
  id: 'dial',
  type: 'GAUGE',
  x: 0,
  y: 0,
  width: 220,
  height: 250,
  rotation: 0,
  zIndex: 0,
  config: { layout: 'dial', min: -20, max: 80, value: 30, unit: '°C', decimals: 1 },
}
const reading = (value: number, quality = 'Good') => ({
  value,
  quality,
  timestamp: '2026-10-14T00:00:00Z',
  datasourceId: 'plc',
})

describe('dial gauge', () => {
  it('draws configured range labels, units and the sample needle position', () => {
    const { container, getByRole } = renderWithProviders(<GaugeWidget widget={widget} />)
    expect(getByRole('img')).toHaveAccessibleName(/30 °C/)
    expect(container.querySelector('[data-gauge-scale]')?.textContent).toContain('-20')
    expect(container.querySelector('[data-gauge-scale]')?.textContent).toContain('80')
    expect(container.querySelector('[data-gauge-needle]')).toHaveStyle({ transform: 'rotate(0deg)' })
  })

  it('updates the needle from a bound runtime tag and shows missing data explicitly', () => {
    const bound = { ...widget, bindings: [{ tagId: 'temperature', property: 'value', bindingType: 'READ' as const }] }
    const { container, rerender } = renderWithProviders(
      <WidgetRenderer widget={bound} runtime values={{ temperature: reading(80) }} />,
    )
    expect(container.querySelector('[data-gauge-needle]')).toHaveStyle({ transform: 'rotate(120deg)' })
    rerender(<WidgetRenderer widget={bound} runtime values={{ temperature: reading(-20) }} />)
    expect(container.querySelector('[data-gauge-needle]')).toHaveStyle({ transform: 'rotate(-120deg)' })
    rerender(<WidgetRenderer widget={bound} runtime values={{}} />)
    expect(container.querySelector('svg')?.textContent).toContain('—')
  })

  it('uses the full dial for ranges smaller than one and clamps an out-of-range needle', () => {
    const small = { ...widget, config: { ...widget.config, min: 0, max: 0.5 } }
    const { container, rerender } = renderWithProviders(<GaugeWidget widget={small} value={0.5} />)
    expect(container.querySelector('[data-gauge-needle]')).toHaveStyle({ transform: 'rotate(120deg)' })
    rerender(<GaugeWidget widget={small} value={-100} />)
    expect(container.querySelector('[data-gauge-needle]')).toHaveStyle({ transform: 'rotate(-120deg)' })
  })

  it('handles invalid ranges without a non-finite needle transform', () => {
    const { container } = renderWithProviders(
      <GaugeWidget widget={{ ...widget, config: { layout: 'dial', min: 5, max: 5 } }} value={55} />,
    )
    expect(container.querySelector('[data-gauge-needle]')).toHaveStyle({ transform: 'rotate(0deg)' })
  })
})
