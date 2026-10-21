import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '../types'
import { ImageWidget } from './ImageWidget'
import { InputWidget } from './ControlWidgets'
import { WidgetRenderer } from './WidgetRenderer'

function widget(type: string, config: Record<string, unknown>): DesignerWidget {
  return { id: 'w1', type, name: 'Pump', x: 0, y: 0, width: 200, height: 120, rotation: 0, zIndex: 0, config }
}

const STATES = [
  { value: 'on', src: '/on.png', alt: 'Running' },
  { value: 0, src: '/off.png' },
]

describe('ImageWidget states', () => {
  it('picks the image and alt text of the state matching the bound value', () => {
    const image = widget('IMAGE', { src: '/default.png', alt: 'Default', states: STATES })
    const { container, rerender } = renderWithProviders(<ImageWidget widget={image} values={{ value: 'on' }} />)
    const img = () => container.querySelector('img')!
    expect(img().getAttribute('src')).toContain('/on.png')
    expect(img()).toHaveAttribute('alt', 'Running')
    // Values are compared as text; a state without alt keeps the widget alt.
    rerender(<ImageWidget widget={image} value={0} />)
    expect(img().getAttribute('src')).toContain('/off.png')
    expect(img()).toHaveAttribute('alt', 'Default')
  })

  it('uses the static value, then the src binding, then the static src', () => {
    const image = widget('IMAGE', { src: '/default.png', value: 'on', states: STATES })
    const { container, rerender } = renderWithProviders(<ImageWidget widget={image} />)
    const src = () => container.querySelector('img')!.getAttribute('src')
    expect(src()).toContain('/on.png')
    rerender(<ImageWidget widget={image} values={{ value: 'unknown', src: '/bound.png' }} />)
    expect(src()).toContain('/bound.png')
    rerender(<ImageWidget widget={image} values={{ value: 'unknown' }} />)
    expect(src()).toContain('/default.png')
  })

  it('renders a saved IMAGE_CHANGER through the IMAGE renderer', () => {
    const changer = widget('IMAGE_CHANGER', { src: '/default.png', value: 'on', states: STATES })
    const { container } = renderWithProviders(<WidgetRenderer widget={changer} />)
    expect(container.querySelector('img')!.getAttribute('src')).toContain('/on.png')
  })
})

describe('InputWidget', () => {
  it('shows a text field unless the input type is number', () => {
    const { container, rerender } = renderWithProviders(
      <InputWidget widget={widget('INPUT', { value: 'abc', placeholder: 'Name' })} />,
    )
    const input = () => container.querySelector('input')!
    expect(input()).toHaveValue('abc')
    expect(input()).not.toHaveClass('font-mono')
    rerender(<InputWidget widget={widget('INPUT', { inputType: 'number', value: 12.345, decimals: 1, unit: 'bar' })} />)
    expect(input()).toHaveValue('12.3')
    expect(input()).toHaveClass('font-mono')
    expect(container).toHaveTextContent('bar')
  })

  it('renders saved TEXT_INPUT and NUMERIC_INPUT widgets as INPUT', () => {
    const text = renderWithProviders(<WidgetRenderer widget={widget('TEXT_INPUT', { value: 'Operator' })} />)
    expect(text.container.querySelector('input')).toHaveValue('Operator')
    text.unmount()
    const numeric = renderWithProviders(<WidgetRenderer widget={widget('NUMERIC_INPUT', { value: 50, unit: '%' })} />)
    expect(numeric.container.querySelector('input')).toHaveValue('50')
    expect(numeric.container.querySelector('input')).toHaveClass('font-mono')
  })
})
