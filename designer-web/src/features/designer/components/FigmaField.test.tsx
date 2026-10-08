import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { FigmaNumberField } from './FigmaField'

describe('FigmaNumberField', () => {
  it('renders input with 2 stepper buttons (increase & decrease)', () => {
    const onChange = vi.fn()
    render(<FigmaNumberField prefix="W" value={100} unit="px" onChange={onChange} />)

    const input = screen.getByLabelText('W') as HTMLInputElement
    expect(input.value).toBe('100')
    expect(input.step).toBe('0.1')

    const increaseBtn = screen.getByRole('button', { name: 'Tăng giá trị' })
    const decreaseBtn = screen.getByRole('button', { name: 'Giảm giá trị' })
    expect(increaseBtn).toBeInTheDocument()
    expect(decreaseBtn).toBeInTheDocument()
  })

  it('increments by 1 unit on click', () => {
    const onChange = vi.fn()
    render(<FigmaNumberField prefix="W" value={100} unit="px" onChange={onChange} />)

    const increaseBtn = screen.getByRole('button', { name: 'Tăng giá trị' })
    fireEvent.mouseDown(increaseBtn, { button: 0 })
    expect(onChange).toHaveBeenCalledWith(101)
  })

  it('decrements by 1 unit on click', () => {
    const onChange = vi.fn()
    render(<FigmaNumberField prefix="W" value={100} unit="px" onChange={onChange} />)

    const decreaseBtn = screen.getByRole('button', { name: 'Giảm giá trị' })
    fireEvent.mouseDown(decreaseBtn, { button: 0 })
    expect(onChange).toHaveBeenCalledWith(99)
  })

  it('supports decimal inputs and 0.1 nudge with Alt key', () => {
    const onChange = vi.fn()
    render(<FigmaNumberField prefix="W" value={100.5} unit="px" onChange={onChange} />)

    const input = screen.getByLabelText('W') as HTMLInputElement
    expect(input.value).toBe('100.5')

    const increaseBtn = screen.getByRole('button', { name: 'Tăng giá trị' })
    fireEvent.mouseDown(increaseBtn, { button: 0, altKey: true })
    expect(onChange).toHaveBeenCalledWith(100.6)
  })

  it('allows typing 1 decimal place and commits rounded value', () => {
    const onChange = vi.fn()
    render(<FigmaNumberField prefix="W" value={100} unit="px" onChange={onChange} />)

    const input = screen.getByLabelText('W') as HTMLInputElement
    fireEvent.change(input, { target: { value: '123.45' } })
    expect(onChange).toHaveBeenCalledWith(123.5)

    fireEvent.blur(input)
    expect(input.value).toBe('123.5')
  })

  it('keeps stepping from the latest value while the button is held', () => {
    vi.useFakeTimers()
    try {
      const onChange = vi.fn()
      render(<FigmaNumberField prefix="W" value={0} onChange={onChange} />)

      const increaseBtn = screen.getByRole('button', { name: 'Tăng giá trị' })
      fireEvent.mouseDown(increaseBtn, { button: 0 })
      act(() => {
        vi.advanceTimersByTime(520)
      })
      fireEvent.mouseUp(increaseBtn)

      expect(onChange.mock.calls.map(([v]) => v)).toEqual([1, 2, 3, 4])
      expect((screen.getByLabelText('W') as HTMLInputElement).value).toBe('4')
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps the precision of a fractional step', () => {
    const onChange = vi.fn()
    render(<FigmaNumberField prefix="R" value={0.6} step={0.05} onChange={onChange} />)

    fireEvent.mouseDown(screen.getByRole('button', { name: 'Giảm giá trị' }), { button: 0 })
    expect(onChange).toHaveBeenLastCalledWith(0.55)

    const input = screen.getByLabelText('R') as HTMLInputElement
    fireEvent.change(input, { target: { value: '0.123' } })
    expect(onChange).toHaveBeenLastCalledWith(0.12)
  })

  it('supports Shift key for 10x increment', () => {
    const onChange = vi.fn()
    render(<FigmaNumberField prefix="W" value={50} unit="px" onChange={onChange} />)

    const increaseBtn = screen.getByRole('button', { name: 'Tăng giá trị' })
    fireEvent.mouseDown(increaseBtn, { button: 0, shiftKey: true })
    expect(onChange).toHaveBeenCalledWith(60)
  })
})
