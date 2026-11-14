import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '../../types'
import { InputWidget } from './InputWidget'

function widget(config: Record<string, unknown>): DesignerWidget {
  return { id: 'in-1', type: 'INPUT', config: { label: 'Field', ...config } } as unknown as DesignerWidget
}

describe('INPUT extended types', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('multiline: Enter keeps editing, blur and Ctrl+Enter commit, Esc discards', () => {
    const onValueChange = vi.fn().mockResolvedValue(true)
    renderWithProviders(
      <InputWidget widget={widget({ inputType: 'multiline', rows: 4 })} value="a" onValueChange={onValueChange} />,
    )
    const area = screen.getByRole('textbox') as HTMLTextAreaElement
    expect(area.tagName).toBe('TEXTAREA')
    expect(area.rows).toBe(4)

    fireEvent.change(area, { target: { value: 'a\nb' } })
    fireEvent.keyDown(area, { key: 'Enter' })
    expect(onValueChange).not.toHaveBeenCalled()
    fireEvent.blur(area)
    expect(onValueChange).toHaveBeenCalledWith('a\nb')

    fireEvent.change(area, { target: { value: 'c' } })
    fireEvent.keyDown(area, { key: 'Enter', ctrlKey: true })
    expect(onValueChange).toHaveBeenLastCalledWith('c')

    fireEvent.change(area, { target: { value: 'zzz' } })
    fireEvent.keyDown(area, { key: 'Escape' })
    expect(area).toHaveValue('a')
  })

  it.each([
    ['date', 'date', '2026-05-10'],
    ['month', 'month', '2026-05'],
    ['time', 'time', '09:30'],
    ['datetime', 'datetime-local', '2026-05-10T09:30'],
  ])('%s: native %s picker writes an ISO string', (inputType, nativeType, iso) => {
    const onValueChange = vi.fn().mockResolvedValue(true)
    renderWithProviders(<InputWidget widget={widget({ inputType })} value="" onValueChange={onValueChange} />)
    const input = screen.getByLabelText('Field') as HTMLInputElement
    expect(input.type).toBe(nativeType)
    fireEvent.change(input, { target: { value: iso } })
    expect(onValueChange).toHaveBeenCalledWith(iso)
  })

  it('date: ignores values outside min/max and passes the limits to the picker', () => {
    const onValueChange = vi.fn().mockResolvedValue(true)
    renderWithProviders(
      <InputWidget
        widget={widget({ inputType: 'date', min: '2026-05-01', max: '2026-05-31' })}
        value=""
        onValueChange={onValueChange}
      />,
    )
    const input = screen.getByLabelText('Field') as HTMLInputElement
    expect(input.min).toBe('2026-05-01')
    expect(input.max).toBe('2026-05-31')
    fireEvent.change(input, { target: { value: '2026-06-02' } })
    expect(onValueChange).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: '2026-05-20' } })
    expect(onValueChange).toHaveBeenCalledWith('2026-05-20')
  })

  it('search: debounces writes, clears with the x button and shows the default placeholder', () => {
    vi.useFakeTimers()
    const onValueChange = vi.fn().mockResolvedValue(true)
    renderWithProviders(<InputWidget widget={widget({ inputType: 'search' })} value="" onValueChange={onValueChange} />)
    const input = screen.getByRole('searchbox')
    expect(input).toHaveAttribute('placeholder', 'Tìm kiếm…')

    fireEvent.change(input, { target: { value: 'pu' } })
    fireEvent.change(input, { target: { value: 'pump' } })
    expect(onValueChange).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(250)
    })
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith('pump')

    // The x button shows while there is text; clearing writes an empty string at once.
    fireEvent.change(input, { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Xóa tìm kiếm' }))
    expect(onValueChange).toHaveBeenLastCalledWith('')
    expect(input).toHaveValue('')
  })

  it('stays read-only without binding on the design canvas and when disabled', () => {
    const { unmount } = renderWithProviders(<InputWidget widget={widget({ inputType: 'multiline' })} />)
    expect(screen.getByRole('textbox')).toHaveAttribute('readonly')
    unmount()
    renderWithProviders(<InputWidget widget={widget({ inputType: 'search', disabled: true })} runtime />)
    expect(screen.getByRole('searchbox')).toHaveAttribute('readonly')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('keeps the value in screen-local state without a binding at runtime', () => {
    renderWithProviders(<InputWidget widget={widget({ inputType: 'date' })} runtime />)
    const input = screen.getByLabelText('Field') as HTMLInputElement
    expect(input.readOnly).toBe(false)
  })
})
