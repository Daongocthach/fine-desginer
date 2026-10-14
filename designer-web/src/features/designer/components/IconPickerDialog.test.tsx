import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { IconPickerDialog } from './IconPickerDialog'

function search(value: string) {
  fireEvent.change(screen.getByPlaceholderText(/Tìm kiếm biểu tượng/i), { target: { value } })
}

describe('IconPickerDialog', () => {
  it('inserts an animated pipe from the SCADA pipes category', () => {
    const onSelect = vi.fn()
    render(<IconPickerDialog open source="scada" onOpenChange={vi.fn()} onSelect={onSelect} />)
    search('ống nước')
    const pipes = document.querySelectorAll('[data-pipe-shape]')
    expect(pipes.length).toBe(11)
    fireEvent.click(pipes[0].closest('button')!)
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        iconSet: 'pipe',
        shape: 'lr',
        config: expect.objectContaining({ flowAnimation: 'dash' }),
      }),
    )
  })

  it('renders the Lucide customizer controls', () => {
    render(<IconPickerDialog open onOpenChange={vi.fn()} onSelect={vi.fn()} />)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Tùy chỉnh')).toBeInTheDocument()
    expect(screen.getByLabelText(/Độ dày nét/i)).toBeInTheDocument()
    expect(screen.getByText('Nét vẽ tuyệt đối')).toBeInTheDocument()
  })

  it('filters icons when user types in search', () => {
    render(<IconPickerDialog open onOpenChange={vi.fn()} onSelect={vi.fn()} />)
    search('bell')
    expect(screen.getByTitle('bell')).toBeInTheDocument()
  })

  it('returns the Lucide icon with the customizer look and closes', () => {
    const handleSelect = vi.fn()
    const handleOpenChange = vi.fn()
    render(<IconPickerDialog open onOpenChange={handleOpenChange} onSelect={handleSelect} />)
    fireEvent.change(screen.getByLabelText(/Độ dày nét/i), { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText(/^Kích thước$/i), { target: { value: '48' } })
    search('activity')
    fireEvent.click(screen.getByTitle('activity'))

    expect(handleSelect).toHaveBeenCalledWith({
      iconSet: 'lucide',
      icon: 'activity',
      config: expect.objectContaining({ strokeWidth: 3, size: 48, absoluteStrokeWidth: false }),
    })
    expect(handleOpenChange).toHaveBeenCalledWith(false)
  })

  it('starts from the widget look when replacing', () => {
    const handleSelect = vi.fn()
    render(
      <IconPickerDialog
        open
        mode="replace"
        onOpenChange={vi.fn()}
        onSelect={handleSelect}
        initialConfig={{ color: '#ff0000' }}
      />,
    )
    search('activity')
    fireEvent.click(screen.getByTitle('activity'))
    expect(handleSelect).toHaveBeenCalledWith(
      expect.objectContaining({ icon: 'activity', config: expect.objectContaining({ color: '#ff0000' }) }),
    )
  })

  it('filters icons by category', () => {
    render(<IconPickerDialog open onOpenChange={vi.fn()} onSelect={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /^Arrows\b/i }))
    expect(screen.getByTitle('arrows-up-from-line')).toBeInTheDocument()
  })

  it('shows SCADA symbols in the same dialog without color controls', () => {
    const handleSelect = vi.fn()
    render(
      <IconPickerDialog open source="scada" current="vertical-tank" onOpenChange={vi.fn()} onSelect={handleSelect} />,
    )
    expect(screen.queryByText('Tùy chỉnh')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Vertical tank' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: /^Bơm/ }))
    expect(screen.queryByRole('button', { name: 'Vertical tank' })).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Centrifugal pump' })[0])
    expect(handleSelect).toHaveBeenCalledWith({ iconSet: 'scada', symbol: 'centrifugal-pump' })
  })

  it('filters SCADA symbols by style and previews P&ID symbols in one color', () => {
    const handleSelect = vi.fn()
    render(<IconPickerDialog open source="scada" onOpenChange={vi.fn()} onSelect={handleSelect} />)
    fireEvent.click(screen.getByRole('button', { name: 'P&ID' }))
    expect(screen.queryByRole('button', { name: 'Left motor pump' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /^Máy nén/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Compressor reci' }))
    expect(handleSelect).toHaveBeenCalledWith({ iconSet: 'scada', symbol: 'pid-compreci' })
  })

  it('picks a built-in SVG code icon with the chosen color', () => {
    const handleSelect = vi.fn()
    render(
      <IconPickerDialog
        open
        source="svg"
        current="pump"
        initialConfig={{ color: '#ff0000' }}
        onOpenChange={vi.fn()}
        onSelect={handleSelect}
      />,
    )
    expect(screen.getByRole('button', { name: 'Pump' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: /^An toàn/ }))
    expect(screen.queryByRole('button', { name: 'Pump' })).not.toBeInTheDocument()
    fireEvent.change(screen.getByPlaceholderText(/Tìm biểu tượng/i), { target: { value: 'hat' } })
    fireEvent.click(screen.getByRole('button', { name: 'Hard hat' }))
    expect(handleSelect).toHaveBeenCalledWith({
      iconSet: 'svg',
      svg: expect.stringContaining('<svg'),
      preset: 'hard-hat',
      color: '#ff0000',
    })
  })

  it('inserts cleaned custom SVG code and blocks invalid code', () => {
    const handleSelect = vi.fn()
    render(<IconPickerDialog open source="svg" initialView="code" onOpenChange={vi.fn()} onSelect={handleSelect} />)
    const code = screen.getByLabelText('Mã SVG')
    const use = screen.getByRole('button', { name: 'Dùng mã này' })

    fireEvent.change(code, { target: { value: '<svg><path d="M0 0"></svg>' } })
    expect(screen.getByRole('alert')).toHaveTextContent('Mã SVG không hợp lệ')
    expect(use).toBeDisabled()

    fireEvent.change(code, {
      target: {
        value: '<svg viewBox="0 0 10 10" onload="x()"><circle cx="5" cy="5" r="4" fill="currentColor"/></svg>',
      },
    })
    expect(use).toBeEnabled()
    fireEvent.click(use)
    const selection = handleSelect.mock.calls[0][0]
    expect(selection).toMatchObject({ iconSet: 'svg', preset: undefined })
    expect(selection.svg).toContain('xmlns="http://www.w3.org/2000/svg"')
    expect(selection.svg).not.toContain('onload')
  })
})
