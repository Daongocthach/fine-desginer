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
        widget={widget({ symbol: 'centrifugal-pump', scadaResizeMode: 'keepRatio', color: '#2563eb' })}
      />,
    )
    const image = screen.getByRole('img', { name: 'Centrifugal pump' })
    expect(image.getAttribute('src')).toMatch(/centrifugal-pump/)
    expect(image.getAttribute('src')).not.toMatch(/^data:/)
  })

  it('does not take the legacy ICON color as a zone color', () => {
    renderWithProviders(
      <WidgetRenderer
        widget={widget({ symbol: 'centrifugal-pump', scadaResizeMode: 'keepRatio', color: '#f8fafc' })}
      />,
    )
    expect(screen.getByRole('img', { name: 'Centrifugal pump' }).getAttribute('src')).not.toMatch(/^data:/)
  })

  it('recolors the chosen zone and keeps the outline, flanges and shading of the symbol', async () => {
    renderWithProviders(
      <WidgetRenderer widget={widget({ symbol: 'centrifugal-pump', scadaColorPrimary: '#2563eb' })} />,
    )
    const svg = await coloredSvg('Centrifugal pump')
    expect(svg).toContain('fill="#2563eb"')
    expect(svg.toLowerCase()).not.toContain('#1c943e')
    expect(svg.toLowerCase()).toContain('#d9d9d9')
    expect(svg).toContain('#727171')
  })

  it('lets two instances of the same symbol have different colors and independent ids', async () => {
    renderWithProviders(
      <>
        <WidgetRenderer
          widget={widget({ symbol: 'horizontal-ball-valve', scadaColorPrimary: '#ff0000', alt: 'First' })}
        />
        <WidgetRenderer
          widget={widget(
            { symbol: 'horizontal-ball-valve', scadaColorPrimary: '#00aa00', alt: 'Second' },
            { id: 'w2' },
          )}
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
    for (const id of ids(first)) expect(first).toContain(`url(#${id})`)
  })

  it('ignores a zone color that is not a plain CSS color', () => {
    renderWithProviders(
      <WidgetRenderer
        widget={widget({
          symbol: 'centrifugal-pump',
          scadaResizeMode: 'keepRatio',
          scadaColorPrimary: 'var(--primary)',
        })}
      />,
    )
    expect(screen.getByRole('img', { name: 'Centrifugal pump' }).getAttribute('src')).not.toMatch(/^data:/)
  })

  it('stretches the drawing over the whole frame unless the proportions are kept', async () => {
    const { rerender } = renderWithProviders(<WidgetRenderer widget={widget({ symbol: 'centrifugal-pump' })} />)
    expect(await coloredSvg('Centrifugal pump')).toContain('preserveAspectRatio="none"')
    expect(screen.getByRole('img', { name: 'Centrifugal pump' }).className).toContain('object-fill')

    rerender(<WidgetRenderer widget={widget({ symbol: 'centrifugal-pump', scadaResizeMode: 'keepRatio' })} />)
    const image = screen.getByRole('img', { name: 'Centrifugal pump' })
    expect(image.getAttribute('src')).toMatch(/centrifugal-pump/)
    expect(image.className).toContain('object-contain')
  })

  it('stretches one-color P&ID symbols as a mask over the whole frame', async () => {
    renderWithProviders(<WidgetRenderer widget={widget({ symbol: 'pid-valveax' })} />)
    await waitFor(() => expect(screen.getByRole('img', { name: 'Valve ax' }).getAttribute('style')).toContain('100%'))
  })

  it('keeps one-color P&ID symbols tinted by the widget color', () => {
    renderWithProviders(<WidgetRenderer widget={widget({ symbol: 'pid-valveax', color: '#ff0000' })} />)
    expect(screen.getByRole('img', { name: 'Valve ax' })).toHaveStyle({ backgroundColor: '#ff0000' })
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
      { symbol: 'horizontal-ball-valve', alt: 'Valve', ...config },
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
    expect(screen.getByRole('img', { name: 'Valve' }).getAttribute('src')).toMatch(/horizontal-ball-valve/)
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

  it('keeps the bound tint of a P&ID symbol working as before', () => {
    const pid = widget(
      { symbol: 'pid-valveax', color: '#0000ff' },
      { bindings: [{ property: 'color', tagId: 'temp', bindingType: 'READ', transform: { rules } }] },
    )
    renderWithProviders(<WidgetRenderer widget={pid} values={snapshot(10)} runtime />)
    expect(screen.getByRole('img', { name: 'Valve ax' })).toHaveStyle({ backgroundColor: '#16a34a' })
  })
})

describe('smart-resize pipes', () => {
  const pipe = (length: number, config: WidgetConfig = {}) =>
    widget(
      {
        symbol: 'horizontal-pipe',
        scadaResizeMode: 'stretch',
        pipeThickness: 20,
        pipeCapSize: 28,
        alt: 'Pipe',
        ...config,
      },
      { width: length, height: 28 },
    )

  async function pieces() {
    const container = await screen.findByRole('img', { name: 'Pipe' })
    await waitFor(() => expect(container.querySelectorAll('img').length).toBeGreaterThan(0))
    return [...container.querySelectorAll('img')] as HTMLImageElement[]
  }

  it('keeps thickness and connector sizes while only the stretch piece takes the new length', async () => {
    const { rerender } = renderWithProviders(<WidgetRenderer widget={pipe(120)} />)
    const short = (await pieces()).map((piece) => ({
      style: piece.getAttribute('style'),
      src: piece.getAttribute('src'),
    }))
    rerender(<WidgetRenderer widget={pipe(300)} />)
    const long = (await pieces()).map((piece) => ({
      style: piece.getAttribute('style'),
      src: piece.getAttribute('src'),
    }))
    // Same images and sizes: nothing is rebuilt or rescaled when the length changes.
    expect(long).toEqual(short)
    expect(short).toHaveLength(5)
    const flexible = short.filter((piece) => !(piece.style ?? '').includes('flex: 0 0 auto'))
    expect(flexible).toHaveLength(1)
    // Body pieces are exactly the thickness high (20 px), connectors the connector size (28 px).
    expect(short[2].style).toContain('height: 20px')
    expect(short[0].style).toContain('height: 28px')
    expect(short[4].style).toContain('height: 28px')
  })

  it('draws a vertical pipe along the other axis', async () => {
    renderWithProviders(
      <WidgetRenderer
        widget={{
          ...pipe(300, { symbol: 'vertical-pipe' }),
          width: 28,
          height: 300,
        }}
      />,
    )
    const container = await screen.findByRole('img', { name: 'Pipe' })
    expect(container.className).toContain('flex-col')
    const parts = await pieces()
    expect(parts[2].getAttribute('style')).toContain('width: 20px')
  })

  it('recolors the pipe zones without touching its geometry', async () => {
    renderWithProviders(
      <WidgetRenderer
        widget={pipe(200, {
          scadaColorPrimary: '#2563eb',
          scadaColorSecondary: '#f59e0b',
          scadaColorOutline: '#111827',
        })}
      />,
    )
    const parts = await pieces()
    const all = parts.map((piece) => decode(piece.getAttribute('src'))).join('\n')
    expect(all).toContain('fill="#2563eb"')
    expect(all).toContain('fill="#f59e0b"')
    expect(all).toContain('stroke="#111827"')
    // Stroke width stays the outline width while the pieces are scaled.
    expect(all).toContain('vector-effect="non-scaling-stroke"')
    expect(all).toContain('stroke-width="1.5"')
  })

  it('gives every piece its own ids so gradients cannot collide', async () => {
    renderWithProviders(<WidgetRenderer widget={pipe(200)} />)
    const parts = await pieces()
    const ids = parts.flatMap((piece) =>
      [...decode(piece.getAttribute('src')).matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]),
    )
    expect(ids.length).toBeGreaterThan(0)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('draws a widget saved without smart resize exactly as before', () => {
    renderWithProviders(
      <WidgetRenderer widget={widget({ symbol: 'horizontal-pipe', alt: 'Old pipe', scadaResizeMode: 'keepRatio' })} />,
    )
    const image = screen.getByRole('img', { name: 'Old pipe' })
    expect(image.tagName).toBe('IMG')
    expect(image.getAttribute('src')).toMatch(/horizontal-pipe/)
  })
})
