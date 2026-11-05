import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { RuntimeConfirmTableDialog } from './RuntimeConfirmTableDialog'

describe('RuntimeConfirmTableDialog', () => {
  it('disables the action button until the exact table name is typed', () => {
    const onConfirm = vi.fn()
    const onClose = vi.fn()

    renderWithProviders(
      <RuntimeConfirmTableDialog
        open={true}
        onClose={onClose}
        tableName="users"
        action="drop"
        onConfirm={onConfirm}
      />,
    )

    const confirmBtn = screen.getByRole('button', { name: 'Xóa bảng' })
    expect(confirmBtn).toBeDisabled()

    const input = screen.getByPlaceholderText('Nhập đúng tên bảng')
    fireEvent.change(input, { target: { value: 'user' } })
    expect(confirmBtn).toBeDisabled()

    fireEvent.change(input, { target: { value: 'users' } })
    expect(confirmBtn).not.toBeDisabled()

    fireEvent.click(confirmBtn)
    expect(onConfirm).toHaveBeenCalled()
  })

  it('renders truncate mode descriptions and action', () => {
    renderWithProviders(
      <RuntimeConfirmTableDialog
        open={true}
        onClose={vi.fn()}
        tableName="logs"
        action="truncate"
        onConfirm={vi.fn()}
      />,
    )

    expect(screen.getByText('Xóa toàn bộ dữ liệu bảng logs?')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Xóa toàn bộ dữ liệu' })).toBeDisabled()
  })
})
