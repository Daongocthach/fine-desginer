import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { IconPickerDialog } from './IconPickerDialog'

function search(value: string) {
  fireEvent.change(screen.getByPlaceholderText(/Tìm kiếm biểu tượng/i), { target: { value } })
}

/** Home goes to the minimum, PageUp adds ten steps and ArrowRight one (fewer re-renders of the icon grid). */
function setSlider(thumb: HTMLElement, stepsFromMin: number) {
  fireEvent.keyDown(thumb, { key: 'Home' })
  for (let step = 0; step < Math.floor(stepsFromMin / 10); step += 1) fireEvent.keyDown(thumb, { key: 'PageUp' })
  for (let step = 0; step < stepsFromMin % 10; step += 1) fireEvent.keyDown(thumb, { key: 'ArrowRight' })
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

  it('renders the Lucide customizer controls in the settings popover', () => {
    render(<IconPickerDialog open onOpenChange={vi.fn()} onSelect={vi.fn()} />)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }))
    expect(screen.getByText('Tùy chỉnh')).toBeInTheDocument()
    expect(screen.getByLabelText(/Độ dày nét/i)).toBeInTheDocument()
    expect(screen.getByText('Nét vẽ tuyệt đối')).toBeInTheDocument()
  })

  it('filters icons when user types in search', () => {
    render(<IconPickerDialog open onOpenChange={vi.fn()} onSelect={vi.fn()} />)
    search('bell')
    expect(screen.getByRole('button', { name: 'bell' })).toBeInTheDocument()
  })

  it('returns the Lucide icon with the customizer look and closes', () => {
    const handleSelect = vi.fn()
    const handleOpenChange = vi.fn()
    render(<IconPickerDialog open onOpenChange={handleOpenChange} onSelect={handleSelect} />)
    // The customizer sliders live in the settings popover; sliders are driven by keyboard (see setSlider).
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }))
    setSlider(screen.getByRole('slider', { name: /Độ dày nét/i }), 10) // 0.5 + 10 × 0.25 = 3
    setSlider(screen.getByRole('slider', { name: /^Kích thước$/i }), 16) // 16 + 16 × 2 = 48
    search('activity')
    fireEvent.click(screen.getByRole('button', { name: 'activity' }))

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
    fireEvent.click(screen.getByRole('button', { name: 'activity' }))
    expect(handleSelect).toHaveBeenCalledWith(
      expect.objectContaining({ icon: 'activity', config: expect.objectContaining({ color: '#ff0000' }) }),
    )
  })

  it('filters icons by category', () => {
    render(<IconPickerDialog open onOpenChange={vi.fn()} onSelect={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: /^Arrows\b/i }))
    expect(screen.getByRole('button', { name: 'arrows-up-from-line' })).toBeInTheDocument()
  })

  it('shows SCADA symbols in the same dialog without color controls', () => {
    const handleSelect = vi.fn()
    render(
      <IconPickerDialog
        open
        source="scada"
        current="template-water-tank"
        onOpenChange={vi.fn()}
        onSelect={handleSelect}
      />,
    )
    expect(screen.queryByText('Tùy chỉnh')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Water tank' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: /^Bơm/ }))
    expect(screen.queryByRole('button', { name: 'Water tank' })).not.toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Motor pump' })[0])
    expect(handleSelect).toHaveBeenCalledWith({ iconSet: 'scada', symbol: 'template-motor-pump' })
  })
})
