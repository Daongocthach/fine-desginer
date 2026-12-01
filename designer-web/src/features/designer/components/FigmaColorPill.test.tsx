import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import { FigmaColorPill } from './FigmaColorPill'

describe('FigmaColorPill', () => {
  it('opens popover with Solid/Linear/Radial tabs and emits canonical gradient string', async () => {
    const onChangeColor = vi.fn()
    renderWithProviders(<FigmaColorPill color="#2563eb" onChangeColor={onChangeColor} ariaLabel="Border paint" />)

    fireEvent.click(screen.getByRole('button', { name: /Border paint/i }))

    const linearTab = await screen.findByRole('tab', { name: /linear|tuyến tính/i })
    fireEvent.mouseDown(linearTab)
    fireEvent.click(linearTab)
    expect(onChangeColor).toHaveBeenCalledWith('linear-gradient(180deg, #2563EB 0%, #0ea5e9 100%)')
  })

  it('displays a compact read-only label when holding a gradient value', () => {
    renderWithProviders(
      <FigmaColorPill
        color="linear-gradient(90deg, #10b981 0%, #0284c7 100%)"
        onChangeColor={vi.fn()}
        ariaLabel="Fill paint"
      />,
    )

    const input = screen.getByLabelText('Fill paint')
    expect(input).toHaveAttribute('readonly')
    expect((input as HTMLInputElement).value).toMatch(/90°/)
  })

  it('hides gradient tabs when allowGradient is false', async () => {
    renderWithProviders(
      <FigmaColorPill color="#ef4444" onChangeColor={vi.fn()} allowGradient={false} ariaLabel="Stop color" />,
    )

    fireEvent.click(screen.getByRole('button', { name: /Stop color/i }))
    await screen.findByRole('button', { name: 'Black' })
    expect(screen.queryByRole('tab', { name: /linear|tuyến tính/i })).not.toBeInTheDocument()
  })
})
