import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { RuntimeTableDialog } from './RuntimeTableDialog'
import * as runtimeAdminHooks from '../hooks/useRuntimeAdmin'

const mutateDeleteRow = vi.fn()

vi.mock('../hooks/useRuntimeAdmin', () => ({
  useRuntimeTableData: vi.fn(),
  useDeleteRuntimeRow: vi.fn(() => ({
    mutate: mutateDeleteRow,
    isPending: false,
  })),
  useAddRuntimeColumn: vi.fn(() => ({
    mutate: vi.fn(),
    isPending: false,
  })),
  useInsertRuntimeRow: vi.fn(() => ({
    mutate: vi.fn(),
    isPending: false,
  })),
  useUpdateRuntimeRow: vi.fn(() => ({
    mutate: vi.fn(),
    isPending: false,
  })),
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
        rowIds: [1, 2],
        editable: true,
        schema: [
          { name: 'id', type: 'INTEGER', notNull: true, primaryKey: true, defaultValue: null },
          { name: 'username', type: 'TEXT', notNull: true, primaryKey: false, defaultValue: null },
        ],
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

  it('renders editing toolbar and actions when canManage is true and table is editable', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeTableData).mockReturnValue({
      data: {
        columns: ['id', 'username'],
        rows: [['u1', 'admin']],
        total: 1,
        rowIds: [10],
        editable: true,
        schema: [
          { name: 'id', type: 'INTEGER', notNull: true, primaryKey: true, defaultValue: null },
          { name: 'username', type: 'TEXT', notNull: false, primaryKey: false, defaultValue: null },
        ],
      },
      isPending: false,
      isError: false,
      error: null,
    } as never)

    renderWithProviders(
      <RuntimeTableDialog projectId="p1" tableName="users" canManage={true} onClose={onClose} />,
    )

    expect(screen.getByRole('button', { name: 'Thêm dòng' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Thêm cột' })).toBeInTheDocument()
    expect(screen.getByText('Thao tác')).toBeInTheDocument()
    expect(screen.getByLabelText('Sửa 1')).toBeInTheDocument()
    expect(screen.getByLabelText('Xoá dòng 1')).toBeInTheDocument()

    // Test delete row confirmation
    fireEvent.click(screen.getByLabelText('Xoá dòng 1'))
    expect(screen.getByText('Xoá dòng này?')).toBeInTheDocument()
    const alertdialog = screen.getByRole('alertdialog')
    fireEvent.click(within(alertdialog).getByRole('button', { name: 'Xoá dòng' }))
    expect(mutateDeleteRow).toHaveBeenCalledWith(10, expect.anything())
  })

  it('renders read-only note and hides editing controls when editable is false', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeTableData).mockReturnValue({
      data: {
        columns: ['id', 'username'],
        rows: [['u1', 'admin']],
        total: 1,
        rowIds: [null],
        editable: false,
        schema: [],
      },
      isPending: false,
      isError: false,
      error: null,
    } as never)

    renderWithProviders(
      <RuntimeTableDialog projectId="p1" tableName="users" canManage={true} onClose={onClose} />,
    )

    expect(screen.getByText(/Bảng chỉ đọc/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Thêm dòng' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Thêm cột' })).not.toBeInTheDocument()
    expect(screen.queryByText('Thao tác')).not.toBeInTheDocument()
  })

  it('handles pagination navigation', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeTableData).mockReturnValue({
      data: {
        columns: ['id'],
        rows: [['u1']],
        total: 100,
        rowIds: [1],
        editable: true,
        schema: [],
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
