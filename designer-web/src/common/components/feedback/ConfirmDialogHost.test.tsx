import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { ConfirmDialogHost } from './ConfirmDialogHost'
import { confirmDialog } from './confirm.store'

describe('confirmDialog', () => {
  it('resolves true when the user confirms', async () => {
    render(<ConfirmDialogHost />)
    let result: Promise<boolean> | undefined
    act(() => {
      result = confirmDialog({ message: 'Discard changes?', confirmLabel: 'Discard' })
    })
    expect(await screen.findByText('Discard changes?')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Discard' }))
    await expect(result).resolves.toBe(true)
  })

  it('resolves false when the user cancels, then shows the next queued request', async () => {
    render(<ConfirmDialogHost />)
    let first: Promise<boolean> | undefined
    act(() => {
      first = confirmDialog({ message: 'First?', cancelLabel: 'No' })
      void confirmDialog('Second?')
    })
    await userEvent.click(await screen.findByRole('button', { name: 'No' }))
    await expect(first).resolves.toBe(false)
    expect(await screen.findByText('Second?')).toBeInTheDocument()
  })
})
