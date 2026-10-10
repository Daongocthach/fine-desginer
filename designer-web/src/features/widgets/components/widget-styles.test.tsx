import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '../types'
import { WidgetRenderer } from './WidgetRenderer'

function widget(type: string, config: Record<string, unknown> = {}): DesignerWidget {
  return { id: 'w1', type, name: 'W', x: 0, y: 0, width: 200, height: 120, rotation: 0, zIndex: 0, config }
}

describe('widget styles shared by designer, preview and runtime', () => {
  it('draws TEXT with the inspector defaults and letter spacing in px', () => {
    renderWithProviders(
      <WidgetRenderer widget={widget('TEXT', { text: 'Hello', letterSpacing: 2, verticalAlign: 'top' })} />,
    )
    expect(screen.getByText('Hello')).toHaveStyle({
      fontSize: '16px',
      fontWeight: '400',
      lineHeight: '1.2',
      letterSpacing: '2px',
      textAlign: 'center',
      alignItems: 'flex-start',
    })
  })

  it('paints the frame background once (not again inside the text)', () => {
    const { container } = renderWithProviders(
      <WidgetRenderer widget={widget('TEXT', { text: 'Hi', background: '#ff000080' })} />,
    )
    const frame = container.firstElementChild as HTMLElement
    expect(frame).toHaveStyle({ background: '#ff000080' })
    expect(screen.getByText('Hi').style.background).toBe('')
  })

  it('mirrors the content for a real flip instead of rotating it', () => {
    const { container } = renderWithProviders(<WidgetRenderer widget={widget('TEXT', { text: 'Hi', flipX: true })} />)
    expect(container.firstElementChild).toHaveStyle({ transform: 'scale(-1, 1)' })
  })

  it('draws a SCADA symbol as a bundled image and reports a missing one', () => {
    const { rerender } = renderWithProviders(
      <WidgetRenderer widget={widget('ICON', { iconSet: 'scada', symbol: 'centrifugal-pump' })} />,
    )
    const image = screen.getByRole('img', { name: 'Centrifugal pump' })
    expect(image.getAttribute('src')).toMatch(/centrifugal-pump/)
    rerender(<WidgetRenderer widget={widget('ICON', { iconSet: 'scada', symbol: 'not-a-symbol' })} />)
    expect(screen.getByText('Không tìm thấy ký hiệu')).toBeInTheDocument()
  })

  it('draws SVG code as a cleaned image in the widget color and reports invalid code', () => {
    const svg = '<svg viewBox="0 0 24 24" onload="x()"><circle cx="12" cy="12" r="8" fill="currentColor"/></svg>'
    const { rerender } = renderWithProviders(
      <WidgetRenderer
        widget={widget('ICON', { iconSet: 'svg', svg, svgPreset: 'custom', alt: 'Dot', color: '#00ff00' })}
      />,
    )
    const src = decodeURIComponent(screen.getByRole('img', { name: 'Dot' }).getAttribute('src') ?? '')
    expect(src).toMatch(/^data:image\/svg\+xml/)
    expect(src).toContain('fill="#00ff00"')
    expect(src).not.toContain('onload')
    rerender(<WidgetRenderer widget={widget('ICON', { iconSet: 'svg', svg: '<div>' })} />)
    expect(screen.getByText('Mã SVG không hợp lệ')).toBeInTheDocument()
  })

  it('tints one-color P&ID symbols with the widget color', () => {
    renderWithProviders(
      <WidgetRenderer widget={widget('ICON', { iconSet: 'scada', symbol: 'pid-valveax', color: '#ff0000' })} />,
    )
    const symbol = screen.getByRole('img', { name: 'Valve ax' })
    expect(symbol).toHaveStyle({ backgroundColor: '#ff0000' })
  })

  it('scales Lucide icon to max width of frame with auto height and centered', () => {
    const { container } = renderWithProviders(
      <WidgetRenderer widget={widget('ICON', { iconSet: 'lucide', icon: 'activity' })} />,
    )
    const svg = container.querySelector('svg')
    expect(svg).toBeInTheDocument()
    expect(svg).toHaveClass('aspect-square')
    expect(svg).toHaveClass('max-h-full')
    expect(svg).toHaveClass('max-w-full')
    expect(svg).toHaveClass('w-full')
    expect(svg).toHaveClass('h-auto')
  })

  it('scales CHECKBOX to max width of frame with auto height and centered', () => {
    const { container } = renderWithProviders(<WidgetRenderer widget={widget('CHECKBOX', { value: true })} />)
    const svg = container.querySelector('svg')
    expect(svg).toBeInTheDocument()
    expect(svg).toHaveClass('aspect-square')
    expect(svg).toHaveClass('max-h-full')
    expect(svg).toHaveClass('max-w-full')
    expect(svg).toHaveClass('w-full')
    expect(svg).toHaveClass('h-auto')
  })

  it('scales RADIO to max width of frame with auto height and centered', () => {
    const { container } = renderWithProviders(<WidgetRenderer widget={widget('RADIO', { value: true })} />)
    const svg = container.querySelector('svg')
    expect(svg).toBeInTheDocument()
    expect(svg).toHaveClass('aspect-square')
    expect(svg).toHaveClass('max-h-full')
    expect(svg).toHaveClass('max-w-full')
    expect(svg).toHaveClass('w-full')
    expect(svg).toHaveClass('h-auto')
  })
})

describe('TAG_TABLE header visibility', () => {
  const columns = [{ id: 'c1', label: 'Cột A' }]
  const rows = [{ id: 'r1', cells: { c1: { text: 'Ô 1' } } }]

  it('shows the title and column header row by default', () => {
    const { container } = renderWithProviders(
      <WidgetRenderer widget={widget('TAG_TABLE', { title: 'Bảng máy', columns, rows })} />,
    )
    expect(screen.getByText('Bảng máy')).toBeInTheDocument()
    expect(container.querySelector('thead')).not.toBeNull()
  })

  it('draws a rounded outer border by default and not when showBorder is off', () => {
    const { container, rerender } = renderWithProviders(
      <WidgetRenderer widget={widget('TAG_TABLE', { columns, rows })} />,
    )
    expect(container.querySelector('table')?.parentElement?.className).toContain('rounded-lg border')
    rerender(<WidgetRenderer widget={widget('TAG_TABLE', { columns, rows, showBorder: false })} />)
    expect(container.querySelector('table')?.parentElement?.className).not.toContain('border ')
  })

  it('hides the title and the column header row when turned off', () => {
    const { container } = renderWithProviders(
      <WidgetRenderer
        widget={widget('TAG_TABLE', {
          title: 'Bảng máy',
          showTitle: false,
          showColumnHeader: false,
          columns,
          rows,
        })}
      />,
    )
    expect(screen.queryByText('Bảng máy')).toBeNull()
    expect(container.querySelector('thead')).toBeNull()
    expect(screen.getByText('Ô 1')).toBeInTheDocument()
    // The first row must not draw a top line on top of the outer border.
    expect(container.querySelector('tbody tr')?.className).not.toContain('border-t')
  })
})
