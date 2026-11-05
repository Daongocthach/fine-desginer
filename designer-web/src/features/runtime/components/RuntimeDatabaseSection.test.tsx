import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { RuntimeDatabaseSection } from './RuntimeDatabaseSection'
import * as runtimeAdminHooks from '../hooks/useRuntimeAdmin'
import type { RuntimeDatabaseInfo } from '../types/runtime.types'

const { mutateCreate, mutateDelete, mutateDeleteDatabase } = vi.hoisted(() => ({
  mutateCreate: vi.fn(),
  mutateDelete: vi.fn(),
  mutateDeleteDatabase: vi.fn(),
}))

vi.mock('../hooks/useRuntimeAdmin', () => ({
  useRuntimeDatabase: vi.fn(),
  useCreateRuntimeBackup: vi.fn(),
  useDeleteRuntimeBackup: vi.fn(),
  useDeleteRuntimeDatabase: vi.fn(),
  useRuntimeTableData: vi.fn(),
}))

vi.mock('@/common/components/ui/sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}))

const sampleDb: RuntimeDatabaseInfo = {
  exists: true,
  fileName: 'runtime.db',
  sizeBytes: 1048576,
  walSizeBytes: 32768,
  schemaVersion: 1,
  createdAt: '2026-03-30T10:00:00Z',
  tables: [
    { name: 'users', rowCount: 15 },
    { name: 'auth_events', rowCount: 120 },
  ],
  backups: [
    {
      fileName: 'runtime-20260330-100000.db',
      sizeBytes: 524288,
      createdAt: '2026-03-30T10:00:00Z',
    },
  ],
}

describe('RuntimeDatabaseSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(runtimeAdminHooks.useCreateRuntimeBackup).mockReturnValue({
      mutate: mutateCreate,
      isPending: false,
    } as never)
    vi.mocked(runtimeAdminHooks.useDeleteRuntimeBackup).mockReturnValue({
      mutate: mutateDelete,
      isPending: false,
    } as never)
    vi.mocked(runtimeAdminHooks.useDeleteRuntimeDatabase).mockReturnValue({
      mutate: mutateDeleteDatabase,
      isPending: false,
    } as never)
    vi.mocked(runtimeAdminHooks.useRuntimeTableData).mockReturnValue({
      data: { columns: ['id'], rows: [['u1']], total: 1 },
      isPending: false,
      isError: false,
      error: null,
    } as never)
  })

  it('renders loading state when query is pending', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
    } as never)

    renderWithProviders(<RuntimeDatabaseSection projectId="p1" canManage={true} />)
    expect(screen.getByRole('status')).toHaveTextContent(/Đang tải/)
  })

  it('renders empty state when database does not exist', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: {
        exists: false,
        fileName: 'runtime.db',
        sizeBytes: 0,
        walSizeBytes: 0,
        schemaVersion: 0,
        createdAt: null,
        tables: [],
        backups: [],
      },
      isPending: false,
      isError: false,
    } as never)

    renderWithProviders(<RuntimeDatabaseSection projectId="p1" canManage={true} />)
    expect(
      screen.getByText('Chưa có dữ liệu – được tạo khi runtime chạy lần đầu'),
    ).toBeInTheDocument()
    expect(screen.queryByText('runtime.db')).not.toBeInTheDocument()
  })

  it('renders database details, table list with counts, and backups when exists is true', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: sampleDb,
      isPending: false,
      isError: false,
    } as never)

    renderWithProviders(<RuntimeDatabaseSection projectId="p1" canManage={true} />)

    expect(screen.getByText('runtime.db')).toBeInTheDocument()
    expect(screen.queryByText('v1')).not.toBeInTheDocument()
    expect(screen.getByText('users')).toBeInTheDocument()
    expect(screen.getByText(/15 dòng/)).toBeInTheDocument()
    expect(screen.getByText('auth_events')).toBeInTheDocument()
    expect(screen.getByText(/120 dòng/)).toBeInTheDocument()
    expect(screen.getByText('runtime-20260330-100000.db')).toBeInTheDocument()
  })

  it('allows ADMIN to trigger backup creation', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: sampleDb,
      isPending: false,
      isError: false,
    } as never)

    renderWithProviders(<RuntimeDatabaseSection projectId="p1" canManage={true} />)

    const backupBtn = screen.getByRole('button', { name: /Sao lưu ngay/i })
    fireEvent.click(backupBtn)

    expect(mutateCreate).toHaveBeenCalled()
  })

  it('opens table dialog when clicking a table name', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: sampleDb,
      isPending: false,
      isError: false,
    } as never)

    renderWithProviders(<RuntimeDatabaseSection projectId="p1" canManage={true} />)

    const tableBtn = screen.getByRole('button', { name: /users/i })
    fireEvent.click(tableBtn)

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Bảng users')).toBeInTheDocument()
  })

  it('opens confirmation and deletes backup when confirmed', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: sampleDb,
      isPending: false,
      isError: false,
    } as never)

    renderWithProviders(<RuntimeDatabaseSection projectId="p1" canManage={true} />)

    const deleteBtn = screen.getByRole('button', { name: 'Xóa' })
    fireEvent.click(deleteBtn)

    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(screen.getByText('Xóa bản sao lưu?')).toBeInTheDocument()
    expect(screen.getByText(/xóa vĩnh viễn/)).toBeInTheDocument()

    const confirmBtn = screen.getByRole('button', { name: 'Xóa' })
    fireEvent.click(confirmBtn)

    expect(mutateDelete).toHaveBeenCalledWith('runtime-20260330-100000.db', expect.anything())
  })

  it('deletes the database after confirmation', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: sampleDb,
      isPending: false,
      isError: false,
    } as never)

    renderWithProviders(<RuntimeDatabaseSection projectId="p1" canManage={true} />)

    fireEvent.click(screen.getByRole('button', { name: 'Xoá database' }))
    expect(screen.getByText('Xoá database?')).toBeInTheDocument()
    expect(screen.getByText(/bản sao lưu vẫn được giữ lại/i)).toBeInTheDocument()
    expect(mutateDeleteDatabase).not.toHaveBeenCalled()

    const dialog = screen.getByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xoá database' }))
    expect(mutateDeleteDatabase).toHaveBeenCalled()
  })

  it('hides backup/delete actions and makes tables read-only for non-ADMIN', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: sampleDb,
      isPending: false,
      isError: false,
    } as never)

    renderWithProviders(<RuntimeDatabaseSection projectId="p1" canManage={false} />)

    expect(screen.queryByRole('button', { name: /Sao lưu ngay/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Xóa' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tải về' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Xoá database' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /users/i })).not.toBeInTheDocument()
    expect(screen.getByText('users')).toBeInTheDocument()
  })
})
