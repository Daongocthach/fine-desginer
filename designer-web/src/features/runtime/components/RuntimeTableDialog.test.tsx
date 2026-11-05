import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { RuntimeTableDialog } from './RuntimeTableDialog'
import * as runtimeAdminHooks from '../hooks/useRuntimeAdmin'

vi.mock('../hooks/useRuntimeAdmin', () => ({
  useRuntimeTableData: vi.fn(),
}))

describe('RuntimeTableDialog', () => {
  const onClose = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders loading state when table data is pending', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeTableData).mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
      error: null,
    } as never)

    renderWithProviders(
      <RuntimeTableDialog projectId="p1" tableName="users" onClose={onClose} />,
    )

    expect(screen.getByRole('status')).toHaveTextContent(/Đang tải dữ liệu/)
  })

  it('renders table columns and rows when data is loaded', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeTableData).mockReturnValue({
      data: {
        columns: ['id', 'username', 'is_active', 'details'],
        rows: [
          ['u1', 'admin', true, { role: 'admin' }],
          ['u2', 'operator', false, null],
        ],
        total: 2,
      },
      isPending: false,
      isError: false,
      error: null,
    } as never)

    renderWithProviders(
      <RuntimeTableDialog projectId="p1" tableName="users" onClose={onClose} />,
    )

    expect(screen.getByText('Bảng users')).toBeInTheDocument()
    expect(screen.getByText('id')).toBeInTheDocument()
    expect(screen.getByText('username')).toBeInTheDocument()
    expect(screen.getByText('admin')).toBeInTheDocument()
    expect(screen.getByText('operator')).toBeInTheDocument()
    expect(screen.getByText('true')).toBeInTheDocument()
    expect(screen.getByText('false')).toBeInTheDocument()
    expect(screen.getByText('null')).toBeInTheDocument()
    expect(screen.getByText('{"role":"admin"}')).toBeInTheDocument()
    expect(screen.getByText(/2 dòng/)).toBeInTheDocument()
  })

  it('handles pagination navigation', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeTableData).mockReturnValue({
      data: {
        columns: ['id'],
        rows: [['u1']],
        total: 100,
      },
      isPending: false,
      isError: false,
      error: null,
    } as never)

    renderWithProviders(
      <RuntimeTableDialog projectId="p1" tableName="users" onClose={onClose} />,
    )

    expect(screen.getByText('Trang 1 / 2')).toBeInTheDocument()
    const nextButton = screen.getByLabelText('Trang sau')
    expect(nextButton).not.toBeDisabled()

    fireEvent.click(nextButton)

    expect(runtimeAdminHooks.useRuntimeTableData).toHaveBeenCalledWith(
      'p1',
      'users',
      { offset: 50, limit: 50 },
      true,
    )
  })

  it('renders error message on load failure', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeTableData).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: new Error('Permission denied'),
    } as never)

    renderWithProviders(
      <RuntimeTableDialog projectId="p1" tableName="users" onClose={onClose} />,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('Permission denied')
  })
})
