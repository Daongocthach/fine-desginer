import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ModernNumberField } from './FigmaDesignSections'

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
