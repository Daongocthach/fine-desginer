import { screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { TagValueSnapshot } from '@/features/tags/types'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget, WidgetConfig } from '../types'
import { WidgetRenderer } from './WidgetRenderer'

function widget(config: WidgetConfig, overrides: Partial<DesignerWidget> = {}): DesignerWidget {
  return {
    id: 'w1',
    type: 'ICON',
    name: 'Symbol',
    x: 0,
    y: 0,
    width: 200,
    height: 120,
    rotation: 0,
    zIndex: 0,
    config: { iconSet: 'scada', ...config },
    ...overrides,
  }
}

const decode = (src: string | null) =>
  decodeURIComponent((src ?? '').replace(/^data:image\/svg\+xml;charset=utf-8,/, ''))

/** SVG text of the recolored image once the symbol file has loaded (the plain image shows until then). */
function coloredSvg(name: string) {
  return waitFor(() => {
    const src = screen.getByRole('img', { name }).getAttribute('src')
    expect(src).toMatch(/^data:image\/svg\+xml/)
    return decode(src)
  })
}

describe('SCADA multi-color symbols', () => {
  it.each(['template-water-tank', 'template-raw-water-basin'])(
    'replaces and clears the embedded title of %s',
    async (symbol) => {
      const { rerender } = renderWithProviders(
        <WidgetRenderer widget={widget({ symbol, scadaTankTitle: 'Bồn <số 1>' })} />,
      )
      await waitFor(() => {
        const svg = decode(screen.getByRole('img').getAttribute('src'))
        expect(svg).toContain('Bồn &lt;số 1&gt;')
        expect(svg).not.toContain('>BỂ NƯỚC THÔ<')
      })
      rerender(<WidgetRenderer widget={widget({ symbol, scadaTankTitle: '' })} />)
      await waitFor(() => {
        const svg = decode(screen.getByRole('img').getAttribute('src'))
        expect(svg).not.toContain('Bồn &lt;số 1&gt;')
        expect(svg).not.toContain('>BỂ NƯỚC THÔ<')
      })
    },
  )
  it('keeps drawing the bundled image when no zone color is set (old screens)', () => {
    renderWithProviders(
      <WidgetRenderer
        widget={widget({ symbol: 'template-motor-pump', scadaResizeMode: 'keepRatio', color: '#2563eb' })}
      />,
    )
    const image = screen.getByRole('img', { name: 'Motor pump' })
    expect(image.getAttribute('src')).toMatch(/template-motor-pump/)
    expect(image.getAttribute('src')).not.toMatch(/^data:/)
  })

  it('does not take the legacy ICON color as a zone color', () => {
    renderWithProviders(
      <WidgetRenderer
        widget={widget({ symbol: 'template-motor-pump', scadaResizeMode: 'keepRatio', color: '#f8fafc' })}
      />,
    )
    expect(screen.getByRole('img', { name: 'Motor pump' }).getAttribute('src')).not.toMatch(/^data:/)
  })

  it('recolors the chosen zone and keeps the outline, flanges and shading of the symbol', async () => {
    renderWithProviders(
      <WidgetRenderer widget={widget({ symbol: 'template-motor-pump', scadaColorPrimary: '#2563eb' })} />,
    )
    const svg = await coloredSvg('Motor pump')
    expect(svg).toContain('fill="#2563eb"')
    expect(svg.toLowerCase()).not.toContain('fill="#16a34a"')
    expect(svg.toLowerCase()).toContain('fill="#cbd5e1"')
    expect(svg.toLowerCase()).toContain('fill="#090d16"')
  })

  it('lets two instances of the same symbol have different colors and independent ids', async () => {
    renderWithProviders(
      <>
        <WidgetRenderer widget={widget({ symbol: 'template-valve', scadaColorPrimary: '#ff0000', alt: 'First' })} />
        <WidgetRenderer
          widget={widget({ symbol: 'template-valve', scadaColorPrimary: '#00aa00', alt: 'Second' }, { id: 'w2' })}
        />
      </>,
    )
    const first = await coloredSvg('First')
    const second = await coloredSvg('Second')
    expect(first).toContain('fill="#ff0000"')
    expect(second).toContain('fill="#00aa00"')
    const ids = (svg: string) => [...svg.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1])
    expect(ids(first).length).toBeGreaterThan(0)
    expect(ids(first).filter((id) => ids(second).includes(id))).toEqual([])
    const definitions = [...new DOMParser().parseFromString(first, 'image/svg+xml').querySelectorAll('defs [id]')].map(
      (element) => element.id,
    )
    expect(definitions.length).toBeGreaterThan(0)
    for (const id of definitions) expect(first).toContain(`url(#${id})`)
  })

  it('ignores a zone color that is not a plain CSS color', () => {
    renderWithProviders(
      <WidgetRenderer
        widget={widget({
          symbol: 'template-motor-pump',
          scadaResizeMode: 'keepRatio',
          scadaColorPrimary: 'var(--primary)',
        })}
      />,
    )
    expect(screen.getByRole('img', { name: 'Motor pump' }).getAttribute('src')).not.toMatch(/^data:/)
  })

  it('draws a placeholder with the id of a symbol that has no drawing', () => {
    renderWithProviders(<WidgetRenderer widget={widget({ symbol: 'no-such-symbol', alt: 'Gone' })} />)
    const placeholder = screen.getByRole('img', { name: 'Gone' })
    expect(placeholder.tagName).toBe('DIV')
    expect(placeholder.textContent).toBe('no-such-symbol')
  })

  it('stretches the drawing over the whole frame unless the proportions are kept', async () => {
    const { rerender } = renderWithProviders(<WidgetRenderer widget={widget({ symbol: 'template-motor-pump' })} />)
    expect(await coloredSvg('Motor pump')).toContain('preserveAspectRatio="none"')
    expect(screen.getByRole('img', { name: 'Motor pump' }).className).toContain('object-fill')

    rerender(<WidgetRenderer widget={widget({ symbol: 'template-motor-pump', scadaResizeMode: 'keepRatio' })} />)
    const image = screen.getByRole('img', { name: 'Motor pump' })
    expect(image.getAttribute('src')).toMatch(/template-motor-pump/)
    expect(image.className).toContain('object-contain')
  })
})

describe('color priority: asset < static color < valid bound value', () => {
  const reading = (value: unknown, quality = 'Good') => ({ value, quality, timestamp: 't', datasourceId: 'd' })
  const rules = [
    { op: '>=', value: 80, result: '#dc2626' },
    { op: '<', value: 80, result: '#16a34a' },
  ]
  const bound = (config: WidgetConfig) =>
    widget(
      { symbol: 'template-valve', alt: 'Valve', ...config },
      { bindings: [{ property: 'scadaColorPrimary', tagId: 'temp', bindingType: 'READ', transform: { rules } }] },
    )
  const snapshot = (value: unknown, quality?: string): TagValueSnapshot => ({ temp: reading(value, quality) })

  it('uses the bound color when the rule matches', async () => {
    renderWithProviders(
      <WidgetRenderer widget={bound({ scadaColorPrimary: '#0000ff' })} values={snapshot(90)} runtime />,
    )
    expect(await coloredSvg('Valve')).toContain('fill="#dc2626"')
  })

  it('falls back to the static color when the bound value is not a color', async () => {
    const invalid = bound({ scadaColorPrimary: '#0000ff' })
    invalid.bindings = [{ property: 'scadaColorPrimary', tagId: 'temp', bindingType: 'READ' }]
    renderWithProviders(<WidgetRenderer widget={invalid} values={snapshot('not a color')} runtime />)
    expect(await coloredSvg('Valve')).toContain('fill="#0000ff"')
  })

  it('falls back to the color of the asset when there is no static color and the bound value is invalid', () => {
    const invalid = bound({ scadaResizeMode: 'keepRatio' })
    invalid.bindings = [{ property: 'scadaColorPrimary', tagId: 'temp', bindingType: 'READ' }]
    renderWithProviders(<WidgetRenderer widget={invalid} values={snapshot(12)} runtime />)
    expect(screen.getByRole('img', { name: 'Valve' }).getAttribute('src')).toMatch(/template-valve/)
  })

  it('ignores a bad-quality reading in strict mode and keeps the static color', async () => {
    renderWithProviders(
      <WidgetRenderer
        widget={bound({ scadaColorPrimary: '#0000ff', strictData: true })}
        values={snapshot(95, 'Bad')}
        runtime
      />,
    )
    expect(await coloredSvg('Valve')).toContain('fill="#0000ff"')
  })
})
