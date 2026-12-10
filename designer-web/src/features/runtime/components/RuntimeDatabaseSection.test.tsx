import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { RuntimeDatabaseSection } from './RuntimeDatabaseSection'
import * as runtimeAdminHooks from '../hooks/useRuntimeAdmin'
import type { RuntimeDatabaseInfo } from '../types/runtime.types'

const { mutateCreate, mutateDelete, mutateDeleteDatabase, mutateDropTable, mutateCreateTable, download, save } =
  vi.hoisted(() => ({
    download: vi.fn(),
    save: vi.fn(),
    mutateCreate: vi.fn(),
    mutateDelete: vi.fn(),
    mutateDeleteDatabase: vi.fn(),
    mutateDropTable: vi.fn(),
    mutateCreateTable: vi.fn(),
  }))

vi.mock('../hooks/useRuntimeAdmin', () => ({
  useRuntimeDatabase: vi.fn(),
  useRuntimeSchema: vi.fn(),
  useExecuteRuntimeSql: vi.fn(),
  useCreateRuntimeBackup: vi.fn(),
  useDeleteRuntimeBackup: vi.fn(),
  useDeleteRuntimeDatabase: vi.fn(),
  useRuntimeTableData: vi.fn(),
  useDropRuntimeTable: vi.fn(),
  useCreateRuntimeTable: vi.fn(),
  useDeleteRuntimeRow: vi.fn(),
  useAddRuntimeColumn: vi.fn(),
  useInsertRuntimeRow: vi.fn(),
  useUpdateRuntimeRow: vi.fn(),
}))

vi.mock('../services/runtime.service', () => ({ downloadRuntimeBackup: download }))
vi.mock('@/features/projects/utils/release.utils', () => ({ saveBlob: save }))

vi.mock('./RuntimeDatabaseTree', () => ({
  RuntimeDatabaseTree: ({
    schemaTables,
    onEditTableData,
    onDropTable,
  }: {
    schemaTables: Array<{ name: string; rowCount: number }>
    onEditTableData: (name: string) => void
    onDropTable: (name: string) => void
  }) => (
    <div data-testid="runtime-database-tree">
      {schemaTables.map((t) => (
        <div key={t.name}>
          <span>{t.name}</span>
          <span>{t.rowCount} dòng</span>
          <button type="button" onClick={() => onEditTableData(t.name)}>
            Sửa dữ liệu {t.name}
          </button>
          <button type="button" onClick={() => onDropTable(t.name)}>
            Xóa bảng {t.name}
          </button>
        </div>
      ))}
    </div>
  ),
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
    vi.mocked(runtimeAdminHooks.useRuntimeSchema).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: false,
    } as never)
    vi.mocked(runtimeAdminHooks.useExecuteRuntimeSql).mockReturnValue({
      mutate: vi.fn(),
      mutateAsync: vi.fn(),
      isPending: false,
    } as never)
    vi.mocked(runtimeAdminHooks.useCreateRuntimeBackup).mockReturnValue({
      mutate: mutateCreate,
      mutateAsync: mutateCreate,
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
    vi.mocked(runtimeAdminHooks.useDropRuntimeTable).mockReturnValue({
      mutate: mutateDropTable,
      mutateAsync: mutateDropTable,
      isPending: false,
    } as never)
    vi.mocked(runtimeAdminHooks.useCreateRuntimeTable).mockReturnValue({
      mutate: mutateCreateTable,
      isPending: false,
    } as never)
    vi.mocked(runtimeAdminHooks.useDeleteRuntimeRow).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as never)
    vi.mocked(runtimeAdminHooks.useRuntimeTableData).mockReturnValue({
      data: { columns: ['id'], rows: [['u1']], total: 1, rowIds: [1], editable: true, schema: [] },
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

    renderWithProviders(<RuntimeDatabaseSection title="Dữ liệu nội bộ" projectId="p1" canManage={true} />)
    expect(screen.getByRole('status')).toHaveTextContent(/Đang tải/)
  })

  it('renders empty state with create table button when database does not exist', () => {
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

    renderWithProviders(<RuntimeDatabaseSection title="Dữ liệu nội bộ" projectId="p1" canManage={true} />)
    expect(screen.getByText('Chưa có dữ liệu – được tạo khi runtime chạy lần đầu')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tạo bảng' })).toBeInTheDocument()
  })

  it('renders database details, table list with counts, and create table button when exists is true', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: sampleDb,
      isPending: false,
      isError: false,
    } as never)

    renderWithProviders(<RuntimeDatabaseSection title="Dữ liệu nội bộ" projectId="p1" canManage={true} />)

    expect(screen.getByText('runtime.db')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tạo bảng' })).toBeInTheDocument()
    expect(screen.getByText('users')).toBeInTheDocument()
    expect(screen.getByText(/15 dòng/)).toBeInTheDocument()
    expect(screen.getByText('auth_events')).toBeInTheDocument()
    expect(screen.getByText(/120 dòng/)).toBeInTheDocument()
  })

  it('downloads a current database snapshot from the single file row', async () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({ data: sampleDb } as never)
    mutateCreate.mockResolvedValue(sampleDb.backups[0])
    const blob = new Blob(['sqlite'])
    download.mockResolvedValue(blob)
    renderWithProviders(<RuntimeDatabaseSection title="Dữ liệu nội bộ" projectId="p1" canManage />)
    fireEvent.click(screen.getByRole('button', { name: 'Tải về' }))
    await waitFor(() => expect(save).toHaveBeenCalledWith(blob, 'runtime.db'))
    expect(download).toHaveBeenCalledWith('p1', sampleDb.backups[0].fileName)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens the SQL query tool when clicking the runtime.db row', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: sampleDb,
      isPending: false,
      isError: false,
    } as never)

    renderWithProviders(<RuntimeDatabaseSection title="Dữ liệu nội bộ" projectId="p1" canManage={true} />)

    fireEvent.click(screen.getByText('runtime.db'))

    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('opens table dialog when clicking "Sửa dữ liệu" on table', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: sampleDb,
      isPending: false,
      isError: false,
    } as never)

    renderWithProviders(<RuntimeDatabaseSection title="Dữ liệu nội bộ" projectId="p1" canManage={true} />)

    fireEvent.click(screen.getByRole('button', { name: 'Sửa dữ liệu users' }))

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Bảng users')).toBeInTheDocument()
  })

  it('drops a table when onDropTable callback is triggered', async () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: sampleDb,
      isPending: false,
      isError: false,
    } as never)

    renderWithProviders(<RuntimeDatabaseSection title="Dữ liệu nội bộ" projectId="p1" canManage={true} />)

    fireEvent.click(screen.getByRole('button', { name: 'Xóa bảng users' }))
    expect(mutateDropTable).toHaveBeenCalledWith('users')
  })

  it('deletes the database after confirmation', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: sampleDb,
      isPending: false,
      isError: false,
    } as never)

    renderWithProviders(<RuntimeDatabaseSection title="Dữ liệu nội bộ" projectId="p1" canManage={true} />)

    fireEvent.click(screen.getByRole('button', { name: 'Xoá database' }))
    expect(screen.getByText('Xoá database?')).toBeInTheDocument()
    expect(screen.getByText(/bản sao lưu vẫn được giữ lại/i)).toBeInTheDocument()
    expect(mutateDeleteDatabase).not.toHaveBeenCalled()

    const dialog = screen.getByRole('alertdialog')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Xóa' }))
    expect(mutateDeleteDatabase).toHaveBeenCalled()
  })

  it('hides backup/delete/create actions and makes tables read-only for non-ADMIN', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: sampleDb,
      isPending: false,
      isError: false,
    } as never)

    renderWithProviders(<RuntimeDatabaseSection title="Dữ liệu nội bộ" projectId="p1" canManage={false} />)

    expect(screen.queryByRole('button', { name: 'Tạo bảng' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mở Query Tool' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tải về' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Xoá database' })).not.toBeInTheDocument()
    expect(screen.getByText('users')).toBeInTheDocument()
  })
})
