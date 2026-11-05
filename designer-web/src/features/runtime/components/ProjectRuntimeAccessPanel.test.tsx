import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { ProjectRuntimeAccessPanel } from './ProjectRuntimeAccessPanel'
import * as runtimeAdminHooks from '../hooks/useRuntimeAdmin'

vi.mock('../hooks/useRuntimeAdmin', () => ({
  useRuntimeDatabase: vi.fn(),
  useRuntimeSchema: vi.fn(),
  useExecuteRuntimeSql: vi.fn(),
  useCreateRuntimeBackup: vi.fn(),
  useDeleteRuntimeBackup: vi.fn(),
  useDeleteRuntimeDatabase: vi.fn(),
  useRuntimeTableData: vi.fn(),
  useCreateRuntimeTable: vi.fn(),
  useDropRuntimeTable: vi.fn(),
}))

describe('ProjectRuntimeAccessPanel', () => {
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
    vi.mocked(runtimeAdminHooks.useDropRuntimeTable).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as never)
    vi.mocked(runtimeAdminHooks.useCreateRuntimeTable).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as never)
    vi.mocked(runtimeAdminHooks.useCreateRuntimeBackup).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as never)
    vi.mocked(runtimeAdminHooks.useDeleteRuntimeBackup).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as never)
    vi.mocked(runtimeAdminHooks.useDeleteRuntimeDatabase).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
    } as never)
    vi.mocked(runtimeAdminHooks.useRuntimeTableData).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: false,
      error: null,
    } as never)
  })

  it('renders the friendly empty state when database does not exist or has no tables', () => {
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

    renderWithProviders(<ProjectRuntimeAccessPanel projectId="project" canManage />)
    expect(screen.getByText('Chưa có bảng nào')).toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  })

  it('lists tables with row counts without manual backup creation', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: {
        exists: true,
        fileName: 'runtime.db',
        sizeBytes: 1048576,
        walSizeBytes: 0,
        schemaVersion: 1,
        createdAt: '2026-11-05T00:00:00Z',
        tables: [
          { name: 'orders', rowCount: 42 },
          { name: 'logs', rowCount: 150 },
        ],
        backups: [],
      },
      isPending: false,
      isError: false,
    } as never)

    renderWithProviders(<ProjectRuntimeAccessPanel projectId="project" canManage />)
    expect(screen.getAllByText('runtime.db').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('orders')).toBeInTheDocument()
    expect(screen.getByText('logs')).toBeInTheDocument()
    expect(screen.getByText(/42 dòng/)).toBeInTheDocument()
    expect(screen.getByText(/150 dòng/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Sao lưu ngay/i })).not.toBeInTheDocument()
  })

  it('shows read-only notice and hides backup creation for non-admin', () => {
    vi.mocked(runtimeAdminHooks.useRuntimeDatabase).mockReturnValue({
      data: {
        exists: true,
        fileName: 'runtime.db',
        sizeBytes: 1024,
        walSizeBytes: 0,
        schemaVersion: 1,
        createdAt: '2026-11-05T00:00:00Z',
        tables: [{ name: 'orders', rowCount: 10 }],
        backups: [],
      },
      isPending: false,
      isError: false,
    } as never)

    renderWithProviders(<ProjectRuntimeAccessPanel projectId="project" canManage={false} />)
    expect(screen.getByRole('note')).toHaveTextContent(/Chỉ quản trị dự án/)
    expect(screen.queryByRole('button', { name: /Sao lưu ngay/i })).not.toBeInTheDocument()
  })
})
