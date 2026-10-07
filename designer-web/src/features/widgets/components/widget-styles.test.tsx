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
    const { container } = renderWithProviders(
      <WidgetRenderer widget={widget('CHECKBOX', { value: true })} />,
    )
    const svg = container.querySelector('svg')
    expect(svg).toBeInTheDocument()
    expect(svg).toHaveClass('aspect-square')
    expect(svg).toHaveClass('max-h-full')
    expect(svg).toHaveClass('max-w-full')
    expect(svg).toHaveClass('w-full')
    expect(svg).toHaveClass('h-auto')
  })

  it('scales RADIO to max width of frame with auto height and centered', () => {
    const { container } = renderWithProviders(
      <WidgetRenderer widget={widget('RADIO', { value: true })} />,
    )
    const svg = container.querySelector('svg')
    expect(svg).toBeInTheDocument()
    expect(svg).toHaveClass('aspect-square')
    expect(svg).toHaveClass('max-h-full')
    expect(svg).toHaveClass('max-w-full')
    expect(svg).toHaveClass('w-full')
    expect(svg).toHaveClass('h-auto')
  })
})
