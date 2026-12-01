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

  it('switches from solid to linear and radial gradient via popover tabs', async () => {
    const onValueChange = vi.fn()
    renderWithProviders(<ColorInput label="Fill" value="#2563eb" onValueChange={onValueChange} />)

    fireEvent.click(screen.getByRole('button', { name: /Fill/i }))

    const linearTab = await screen.findByRole('tab', { name: /linear|tuyến tính/i })
    fireEvent.mouseDown(linearTab)
    fireEvent.click(linearTab)
    expect(onValueChange).toHaveBeenCalledWith('linear-gradient(180deg, #2563eb 0%, #0ea5e9 100%)')

    const radialTab = screen.getByRole('tab', { name: /radial|tỏa tròn/i })
    fireEvent.mouseDown(radialTab)
    fireEvent.click(radialTab)
    expect(onValueChange).toHaveBeenCalledWith('radial-gradient(circle at 50% 50%, #2563eb 0%, #0ea5e9 100%)')
  })

  it('renders compact read-only label and hides inline opacity for gradient values', () => {
    renderWithProviders(
      <ColorInput
        label="Surface"
        value="linear-gradient(135deg, #2563eb 0%, #0ea5e9 100%)"
        onValueChange={vi.fn()}
      />,
    )

    const input = screen.getByLabelText('Surface')
    expect(input).toHaveAttribute('readonly')
    expect((input as HTMLInputElement).value).toMatch(/135°/)
    expect(screen.queryByLabelText(/Surface.*opacity|độ mờ/i)).not.toBeInTheDocument()
  })

  it('hides gradient mode tabs when allowGradient is false', async () => {
    renderWithProviders(
      <ColorInput label="Grid" value="#e2e8f0" allowGradient={false} onValueChange={vi.fn()} />,
    )

    fireEvent.click(screen.getByRole('button', { name: /Grid/i }))
    await screen.findByRole('button', { name: '50%' })
    expect(screen.queryByRole('tab', { name: /linear|tuyến tính/i })).not.toBeInTheDocument()
  })
})
