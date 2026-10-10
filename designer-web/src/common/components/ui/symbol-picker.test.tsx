import { useState } from 'react'
import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { Input } from './input'
import { Textarea } from './textarea'

function ControlledField() {
  const [value, setValue] = useState('m3/h')
  return <Input label="Unit" enableSymbols value={value} onChange={(event) => setValue(event.target.value)} />
}

describe('symbol insertion', () => {
  it('replaces selected text and restores the caret in a controlled input', async () => {
    const user = userEvent.setup()
    renderWithProviders(<ControlledField />)
    const field = screen.getByRole('textbox') as HTMLInputElement
    field.focus()
    field.setSelectionRange(1, 2)
    await user.click(screen.getByRole('button', { name: 'Chèn ký hiệu' }))
    await user.click(screen.getByRole('button', { name: '³' }))
    expect(field).toHaveValue('m³/h')
    expect(field).toHaveFocus()
    expect(field.selectionStart).toBe(2)
    await user.keyboard('s')
    expect(field).toHaveValue('m³s/h')
  })

  it('supports uncontrolled textarea and respects maxLength', async () => {
    const user = userEvent.setup()
    renderWithProviders(<Textarea label="Text" enableSymbols defaultValue="m" maxLength={2} />)
    const field = screen.getByRole('textbox') as HTMLTextAreaElement
    field.focus()
    field.setSelectionRange(1, 1)
    await user.click(screen.getByRole('button', { name: 'Chèn ký hiệu' }))
    await user.click(screen.getByRole('button', { name: '²' }))
    expect(field).toHaveValue('m²')
    await user.click(screen.getByRole('button', { name: 'Chèn ký hiệu' }))
    await user.click(screen.getByRole('button', { name: '³' }))
    expect(field).toHaveValue('m²')
    fireEvent.blur(field)
  })

  it('excludes ordinary, technical, disabled and read-only inputs', () => {
    renderWithProviders(
      <>
        <Input label="Name" />
        <Input label="Number" type="number" enableSymbols />
        <Input label="Disabled" enableSymbols disabled />
        <Textarea label="Read only" enableSymbols readOnly />
      </>,
    )
    expect(screen.queryByRole('button', { name: 'Chèn ký hiệu' })).not.toBeInTheDocument()
  })
})
