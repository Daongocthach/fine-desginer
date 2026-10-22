import { act, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SCADA_TANK_BODIES, type ScadaTankBody } from '../constants/scada-tank-body.constants'
import { ScadaTankLiquid } from './ScadaTankLiquid'

/** A tank body without a readout panel: the level shows as a badge over the liquid. */
const PLAIN_BODY: ScadaTankBody = { shape: 'rect', x0: 10, y0: 0, x1: 90, y1: 100 }

const draw = (config: Record<string, unknown>) => (
  <ScadaTankLiquid
    body={PLAIN_BODY}
    config={{ iconSet: 'scada', ...config }}
    viewWidth={600}
    viewHeight={1000}
    fill={false}
    locale="en"
  />
)

afterEach(() => vi.useRealTimers())

describe('ScadaTankLiquid', () => {
  it('raises the liquid surface with the level and eases the move', () => {
    const { container, rerender } = render(draw({ scadaLevel: 25, scadaLevelMs: 1200 }))
    const surface = () => container.querySelector('[data-tank-surface]') as SVGGElement
    expect(surface().getAttribute('data-tank-surface')).toBe('750')
    expect(surface().style.transition).toContain('1200ms')
    rerender(draw({ scadaLevel: 75, scadaLevelMs: 1200 }))
    expect(surface().getAttribute('data-tank-surface')).toBe('250')
    expect(container.querySelector('path[fill="#e2e8f0"]')).toBeNull()
    // The template tank's own fixed liquid is covered.
    const template = render(
      <ScadaTankLiquid
        body={SCADA_TANK_BODIES['template-water-tank']}
        config={{ iconSet: 'scada', symbol: 'template-water-tank', scadaLevel: 25 }}
        viewWidth={280}
        viewHeight={370}
        fill={false}
        locale="en"
      />,
    )
    expect(template.container.querySelector('path[fill="#e2e8f0"]')).not.toBeNull()
  })

  it('shows thresholds, the scale and the value badge', () => {
    const { container } = render(
      draw({
        scadaLevel: 95,
        scadaLevelHigh: 90,
        scadaLevelLow: 10,
        scadaLevelScale: true,
        scadaLevelDisplay: 'value',
        scadaLevelUnit: 'm³',
      }),
    )
    expect(container.querySelector('svg')?.getAttribute('data-tank-status')).toBe('high')
    expect(container.querySelectorAll('[data-tank-threshold]')).toHaveLength(2)
    expect(container.querySelector('[data-tank-scale]')?.textContent).toContain('100')
    expect(container.querySelector('[data-tank-badge]')?.textContent).toContain('95.00 m³')
  })

  it('shows a rising or falling arrow for a few seconds after a change', () => {
    vi.useFakeTimers()
    const { container, rerender } = render(draw({ scadaLevel: 40, scadaLevelTrend: true }))
    const badge = () => container.querySelector('[data-tank-badge]')
    expect(badge()).toBeNull()
    rerender(draw({ scadaLevel: 55, scadaLevelTrend: true }))
    expect(badge()?.getAttribute('data-tank-trend')).toBe('up')
    rerender(draw({ scadaLevel: 50, scadaLevelTrend: true }))
    expect(badge()?.getAttribute('data-tank-trend')).toBe('down')
    act(() => {
      vi.advanceTimersByTime(6000)
    })
    expect(badge()).toBeNull()
  })

  it('draws the digital readout of the template tanks, in % by default, colored by status', () => {
    const template = (config: Record<string, unknown>) => (
      <ScadaTankLiquid
        body={SCADA_TANK_BODIES['template-raw-water-basin']}
        config={{ iconSet: 'scada', symbol: 'template-raw-water-basin', ...config }}
        viewWidth={250}
        viewHeight={260}
        fill={false}
        locale="en"
      />
    )
    const { container, rerender } = render(template({ scadaLevel: 45 }))
    const readout = () => container.querySelector('[data-tank-readout]')
    expect(readout()?.textContent).toBe('45 %')
    // The basin shows its scale by default (its own staff is covered).
    expect(container.querySelector('[data-tank-scale]')).not.toBeNull()
    rerender(
      template({
        scadaLevel: 2.85,
        scadaLevelMax: 3,
        scadaLevelHigh: 2.7,
        scadaLevelDisplay: 'value',
        scadaLevelUnit: 'm',
        scadaLevelTitle: 'LT-101',
      }),
    )
    expect(readout()?.textContent).toBe('LT-1012.85 m')
    expect(readout()?.querySelector('rect[stroke="#ef4444"]')).not.toBeNull()
  })
})
