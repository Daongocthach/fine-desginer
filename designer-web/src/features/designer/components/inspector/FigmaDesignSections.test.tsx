import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { DesignerWidget } from '@/features/widgets/types'
import { renderWithProviders } from '@/test/render'
import { FigmaNumberField as ModernNumberField } from '../FigmaField'
import { EffectsSection, StrokeSection } from './FigmaDesignSections'

describe('ModernNumberField', () => {
  it('renders input with 2 stepper buttons (increase & decrease)', () => {
    const onChange = vi.fn()
    render(<ModernNumberField prefix="W" value={200} unit="px" ariaLabel="Width" onChange={onChange} />)

    const input = screen.getByLabelText('Width') as HTMLInputElement
    expect(input.value).toBe('200')
    expect(input.step).toBe('0.1')

    const increaseBtn = screen.getByRole('button', { name: 'Tăng giá trị' })
    const decreaseBtn = screen.getByRole('button', { name: 'Giảm giá trị' })
    expect(increaseBtn).toBeInTheDocument()
    expect(decreaseBtn).toBeInTheDocument()
  })

  it('increments by 1 unit on click', () => {
    const onChange = vi.fn()
    render(<ModernNumberField prefix="W" value={200} unit="px" ariaLabel="Width" onChange={onChange} />)

    const increaseBtn = screen.getByRole('button', { name: 'Tăng giá trị' })
    fireEvent.mouseDown(increaseBtn, { button: 0 })
    expect(onChange).toHaveBeenCalledWith(201)
  })

  it('decrements by 1 unit on click', () => {
    const onChange = vi.fn()
    render(<ModernNumberField prefix="W" value={200} unit="px" ariaLabel="Width" onChange={onChange} />)

    const decreaseBtn = screen.getByRole('button', { name: 'Giảm giá trị' })
    fireEvent.mouseDown(decreaseBtn, { button: 0 })
    expect(onChange).toHaveBeenCalledWith(199)
  })

  it('supports decimal inputs and 0.1 nudge with Alt key', () => {
    const onChange = vi.fn()
    render(<ModernNumberField prefix="H" value={50.4} unit="px" ariaLabel="Height" onChange={onChange} />)

    const input = screen.getByLabelText('Height') as HTMLInputElement
    expect(input.value).toBe('50.4')

    const increaseBtn = screen.getByRole('button', { name: 'Tăng giá trị' })
    fireEvent.mouseDown(increaseBtn, { button: 0, altKey: true })
    expect(onChange).toHaveBeenCalledWith(50.5)
  })

  it('allows typing 1 decimal place and rounds appropriately', () => {
    const onChange = vi.fn()
    render(<ModernNumberField prefix="X" value={10} unit="px" ariaLabel="X" onChange={onChange} />)

    const input = screen.getByLabelText('X') as HTMLInputElement
    fireEvent.change(input, { target: { value: '15.67' } })
    expect(onChange).toHaveBeenCalledWith(15.7)

    fireEvent.blur(input)
    expect(input.value).toBe('15.7')
  })
})

describe('optional design sections', () => {
  const widget: DesignerWidget = {
    id: 'w1',
    type: 'PANEL',
    x: 0,
    y: 0,
    width: 200,
    height: 100,
    rotation: 0,
    zIndex: 0,
    config: {},
  }

  it('collapses unused styling and lets the user expand it', () => {
    renderWithProviders(
      <>
        <StrokeSection widget={widget} onConfigChange={vi.fn()} />
        <EffectsSection widget={widget} onConfigChange={vi.fn()} />
      </>,
    )
    const stroke = screen.getByRole('button', { name: 'Viền' })
    expect(stroke).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('button', { name: 'Hiệu ứng' })).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(stroke)
    expect(stroke).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById(stroke.getAttribute('aria-controls')!)).toBeVisible()
  })

  it('reveals configured borders and shadows on first render', () => {
    const configured = { ...widget, config: { borderWidth: 2, borderColor: '#000000', shadowSize: 'sm' } }
    renderWithProviders(
      <>
        <StrokeSection widget={configured} onConfigChange={vi.fn()} />
        <EffectsSection widget={configured} onConfigChange={vi.fn()} />
      </>,
    )
    expect(screen.getByRole('button', { name: 'Viền' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('button', { name: 'Hiệu ứng' })).toHaveAttribute('aria-expanded', 'true')
  })
})
