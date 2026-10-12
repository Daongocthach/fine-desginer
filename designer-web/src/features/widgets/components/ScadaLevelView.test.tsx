import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget, WidgetConfig } from '../types'
import { WidgetRenderer } from './WidgetRenderer'

function tank(config: WidgetConfig): DesignerWidget {
  return {
    id: 't1',
    type: 'ICON',
    name: 'Tank',
    x: 0,
    y: 0,
    width: 120,
    height: 200,
    rotation: 0,
    zIndex: 0,
    config: { iconSet: 'scada', symbol: 'vertical-tank', alt: 'Tank', ...config },
  }
}

/** Heights of the liquid rects once the drawing has been inlined. */
function liquidHeights() {
  return waitFor(() => {
    const rects = screen.getByRole('img', { name: 'Tank' }).querySelectorAll('[data-scada-liquid]')
    expect(rects.length).toBe(2)
    return [...rects].map((rect) => Number(rect.getAttribute('height')))
  })
}

describe('SCADA tank level', () => {
  it('keeps the plain image while no level is set (old screens)', () => {
    renderWithProviders(<WidgetRenderer widget={tank({})} />)
    expect(screen.getByRole('img', { name: 'Tank' }).getAttribute('src')).toMatch(/vertical-tank/)
  })

  it('sets the liquid to the share of the sight glass given by the value and its range', async () => {
    // vertical-tank glass: 203 (100 %) … 968 (0 %), liquid bottom 968 → 765 high when full.
    renderWithProviders(<WidgetRenderer widget={tank({ scadaLevel: 50, scadaLevelMin: 0, scadaLevelMax: 100 })} />)
    expect(await liquidHeights()).toEqual([382.5, 382.5])
  })

  it('maps a custom range and clamps values outside it', async () => {
    renderWithProviders(<WidgetRenderer widget={tank({ scadaLevel: 900, scadaLevelMin: 100, scadaLevelMax: 500 })} />)
    expect(await liquidHeights()).toEqual([765, 765])
  })

  it('applies the liquid color to the tinted rect only', async () => {
    renderWithProviders(<WidgetRenderer widget={tank({ scadaLevel: 10, scadaLevelColor: '#16a34a' })} />)
    await liquidHeights()
    const [tint, bubbles] = [...screen.getByRole('img', { name: 'Tank' }).querySelectorAll('[data-scada-liquid]')]
    expect(tint.getAttribute('fill')).toBe('#16a34a')
    expect(bubbles.getAttribute('fill')).toMatch(/^url\(#.+liquid\)$/)
  })
})
