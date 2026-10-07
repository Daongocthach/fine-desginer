import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { listDatabaseConnections, testSavedDatabaseConnection } from '../services'
import type { DatabaseConnection } from '../types'
import { renderWithProviders } from '@/test/render'
import { DatabaseConnectionsSidebarPanel } from './DatabaseConnectionsSidebarPanel'

vi.mock('../services', () => ({
  listDatabaseConnections: vi.fn(),
  testSavedDatabaseConnection: vi.fn(),
  createDatabaseConnection: vi.fn(),
  updateDatabaseConnection: vi.fn(),
  deleteDatabaseConnection: vi.fn(),
  testDraftDatabaseConnection: vi.fn(),
}))

function makeConnection(overrides: Partial<DatabaseConnection> = {}): DatabaseConnection {
  return {
    id: 'conn-1',
    projectId: 'project-1',
    name: 'Historian',
    type: 'POSTGRESQL',
    host: 'db.local',
    port: 5432,
    databaseName: 'history',
    username: 'scada',
    tlsEnabled: false,
    tlsVerifyCertificate: true,
    connectTimeoutMs: 10000,
    hasPassword: true,
    lastTestStatus: null,
    lastTestedAt: null,
    lastTestDurationMs: null,
    lastTestErrorCode: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('DatabaseConnectionsSidebarPanel', () => {
  beforeEach(() => {
    vi.mocked(listDatabaseConnections).mockReset()
    vi.mocked(testSavedDatabaseConnection).mockReset()
  })

  it('renders connections as cards with test, edit and delete actions for admins', async () => {
    vi.mocked(listDatabaseConnections).mockResolvedValue({
      items: [makeConnection()],
      total: 1,
      offset: 0,
      limit: 20,
    })
    vi.mocked(testSavedDatabaseConnection).mockResolvedValue({
      success: true,
      testedAt: '2026-01-01T00:00:00.000Z',
      durationMs: 10,
      message: 'ok',
    })

    renderWithProviders(<DatabaseConnectionsSidebarPanel projectId="project-1" canManage />)

    expect(await screen.findByText('Historian')).toBeInTheDocument()
    expect(screen.getByText('db.local:5432')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sửa Historian' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Xóa Historian' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra kết nối Historian' }))
    await waitFor(() => expect(testSavedDatabaseConnection).toHaveBeenCalledWith('project-1', 'conn-1', {}))

    fireEvent.click(screen.getByRole('button', { name: 'Xóa Historian' }))
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument()
  })

  it('hides management actions for read-only members', async () => {
    vi.mocked(listDatabaseConnections).mockResolvedValue({
      items: [makeConnection()],
      total: 1,
      offset: 0,
      limit: 20,
    })

    renderWithProviders(<DatabaseConnectionsSidebarPanel projectId="project-1" canManage={false} />)

    expect(await screen.findByText('Historian')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Thêm kết nối' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sửa Historian' })).not.toBeInTheDocument()
  })

  it('loads the next page on demand', async () => {
    vi.mocked(listDatabaseConnections)
      .mockResolvedValueOnce({ items: [makeConnection()], total: 2, offset: 0, limit: 20 })
      .mockResolvedValueOnce({
        items: [makeConnection({ id: 'conn-2', name: 'Reports' })],
        total: 2,
        offset: 1,
        limit: 20,
      })

    renderWithProviders(<DatabaseConnectionsSidebarPanel projectId="project-1" canManage />)

    fireEvent.click(await screen.findByRole('button', { name: 'Tải thêm' }))
    expect(await screen.findByText('Reports')).toBeInTheDocument()
    expect(listDatabaseConnections).toHaveBeenLastCalledWith(
      'project-1',
      expect.objectContaining({ offset: 1 }),
      expect.any(AbortSignal),
    )
    expect(screen.queryByRole('button', { name: 'Tải thêm' })).not.toBeInTheDocument()
  })
})
