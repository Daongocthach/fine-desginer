import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import { ColorInput } from './color-input'

describe('ColorInput', () => {
  it('renders swatch, hex input, and opacity input by default', () => {
    renderWithProviders(<ColorInput label="Background Color" value="#38bdf8" onValueChange={vi.fn()} />)

    // Label links to the hex input
    const hexInput = screen.getByLabelText('Background Color')
    expect(hexInput).toBeInTheDocument()
    expect(hexInput).toHaveValue('#38bdf8')

    // Opacity input shows 100%
    const opacityInput = screen.getByLabelText(/Background Color.*opacity|độ mờ/i)
    expect(opacityInput).toBeInTheDocument()
    expect(opacityInput).toHaveValue(100)

    // Swatch trigger button is present
    const swatch = screen.getByRole('button', { name: /Background Color/i })
    expect(swatch).toBeInTheDocument()
  })

  it('parses initial 8-digit hex and displays corresponding opacity percentage', () => {
    renderWithProviders(<ColorInput label="Accent Color" value="#38bdf880" onValueChange={vi.fn()} />)

    const hexInput = screen.getByLabelText('Accent Color')
    expect(hexInput).toHaveValue('#38bdf880')

    const opacityInput = screen.getByLabelText(/Accent Color.*opacity|độ mờ/i)
    expect(opacityInput).toHaveValue(50)
  })

  it('calls onValueChange when typing in the hex input', () => {
    const onValueChange = vi.fn()
    renderWithProviders(<ColorInput label="Color" value="#ffffff" onValueChange={onValueChange} />)

    const hexInput = screen.getByLabelText('Color')
    fireEvent.change(hexInput, { target: { value: '#ff0000' } })
    expect(onValueChange).toHaveBeenCalledWith('#ff0000')
  })

  it('calls onValueChange with updated alpha when typing in the opacity input', () => {
    const onValueChange = vi.fn()
    renderWithProviders(<ColorInput label="Color" value="#38bdf8" onValueChange={onValueChange} />)

    const opacityInput = screen.getByLabelText(/Color.*opacity|độ mờ/i)
    fireEvent.change(opacityInput, { target: { value: '50' } })
    expect(onValueChange).toHaveBeenCalledWith('#38bdf880')

    fireEvent.change(opacityInput, { target: { value: '0' } })
    expect(onValueChange).toHaveBeenCalledWith('#38bdf800')

    fireEvent.change(opacityInput, { target: { value: '100' } })
    expect(onValueChange).toHaveBeenCalledWith('#38bdf8')
  })

  it('hides the opacity input on the row when showOpacity is false', () => {
    renderWithProviders(<ColorInput label="Color" value="#38bdf8" showOpacity={false} onValueChange={vi.fn()} />)

    expect(screen.getByLabelText('Color')).toBeInTheDocument()
    expect(screen.queryByLabelText(/Color.*opacity|độ mờ/i)).not.toBeInTheDocument()
  })

  it('opens popover when clicking swatch and allows selecting opacity presets', async () => {
    const onValueChange = vi.fn()
    renderWithProviders(<ColorInput label="Fill" value="#2563eb" onValueChange={onValueChange} />)

    const swatch = screen.getByRole('button', { name: /Fill/i })
    fireEvent.click(swatch)

    // The Popover content is shown with opacity presets
    const preset50 = await screen.findByRole('button', { name: '50%' })
    expect(preset50).toBeInTheDocument()

    fireEvent.click(preset50)
    expect(onValueChange).toHaveBeenCalledWith('#2563eb80')
  })

  it('preserves existing opacity when clicking a color preset in the popover', async () => {
    const onValueChange = vi.fn()
    renderWithProviders(<ColorInput label="Fill" value="#2563eb80" onValueChange={onValueChange} />)

    const swatch = screen.getByRole('button', { name: /Fill/i })
    fireEvent.click(swatch)

    // Find a preset color button, e.g. Black (#000000)
    const blackPreset = await screen.findByRole('button', { name: 'Black' })
    expect(blackPreset).toBeInTheDocument()

    fireEvent.click(blackPreset)
    // 50% opacity (0x80) is preserved!
    expect(onValueChange).toHaveBeenCalledWith('#00000080')
  })

  it('disables all inputs when disabled prop is true', () => {
    renderWithProviders(<ColorInput label="Disabled Color" value="#38bdf8" disabled onValueChange={vi.fn()} />)

    expect(screen.getByLabelText('Disabled Color')).toBeDisabled()
    expect(screen.getByLabelText(/Disabled Color.*opacity|độ mờ/i)).toBeDisabled()
    expect(screen.getByRole('button', { name: /Disabled Color/i })).toBeDisabled()
  })
})
