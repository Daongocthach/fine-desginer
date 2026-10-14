import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDatabaseConnection, listDraftDatabases, listSavedDatabases } from '../services'
import type { DatabaseConnection } from '../types'
import { renderWithProviders } from '@/test/render'
import { DatabaseConnectionFormDialog } from './DatabaseConnectionFormDialog'

vi.mock('../services', () => ({
  createDatabaseConnection: vi.fn(),
  updateDatabaseConnection: vi.fn(),
  listDraftDatabases: vi.fn(),
  listSavedDatabases: vi.fn(),
}))

const connection: DatabaseConnection = {
  id: 'conn-1',
  projectId: 'project-1',
  name: 'Historian',
  type: 'SQL_SERVER',
  host: '10.0.0.5',
  port: 1433,
  databaseName: 'history',
  username: 'sa',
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
}

function renderDialog(current: DatabaseConnection | null = null) {
  return renderWithProviders(
    <DatabaseConnectionFormDialog open onOpenChange={vi.fn()} projectId="project-1" connection={current} />,
  )
}

describe('DatabaseConnectionFormDialog', () => {
  beforeEach(() => {
    vi.mocked(createDatabaseConnection).mockReset()
    vi.mocked(listDraftDatabases).mockReset()
    vi.mocked(listSavedDatabases).mockReset()
  })

  it('asks for the name before moving to the server step', async () => {
    renderDialog()

    fireEvent.click(screen.getByRole('button', { name: /Tiếp theo/ }))

    expect(await screen.findByText(/Vui lòng nhập thông tin này/)).toBeInTheDocument()
    expect(screen.queryByLabelText(/^Máy chủ \(host\)/)).not.toBeInTheDocument()
  })

  it('loads the databases after the credentials and saves the picked one', async () => {
    vi.mocked(listDraftDatabases).mockResolvedValue({
      success: true,
      durationMs: 12,
      databases: ['mes'],
      message: 'ok',
    })
    vi.mocked(createDatabaseConnection).mockResolvedValue(connection)
    renderDialog()

    fireEvent.change(screen.getByLabelText(/^Tên kết nối/), { target: { value: 'MES' } })
    fireEvent.click(screen.getByRole('button', { name: /Tiếp theo/ }))

    fireEvent.change(await screen.findByLabelText(/^Máy chủ \(host\)/), {
      target: { value: '192.168.1.20' },
    })
    fireEvent.change(screen.getByLabelText(/^Username/), { target: { value: 'sa' } })
    const password = screen.getByLabelText(/^Mật khẩu/)
    fireEvent.change(password, { target: { value: 'secret' } })
    fireEvent.blur(password)

    await waitFor(() =>
      expect(listDraftDatabases).toHaveBeenCalledWith('project-1', {
        type: 'POSTGRESQL',
        host: '192.168.1.20',
        port: 5432,
        username: 'sa',
        password: 'secret',
        tlsEnabled: false,
        tlsVerifyCertificate: true,
        connectTimeoutMs: 10000,
      }),
    )
    expect(await screen.findByText(/Tìm thấy 1 database/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^Lưu$/ }))

    await waitFor(() =>
      expect(createDatabaseConnection).toHaveBeenCalledWith(
        'project-1',
        expect.objectContaining({ name: 'MES', databaseName: 'mes', password: 'secret' }),
      ),
    )
  })

  it('lists the databases of a saved connection with its saved password', async () => {
    vi.mocked(listSavedDatabases).mockResolvedValue({
      success: false,
      durationMs: 5,
      databases: [],
      errorCode: 'AUTH_FAILED',
      message: 'auth',
    })
    renderDialog(connection)

    fireEvent.click(screen.getByRole('button', { name: /Tiếp theo/ }))

    await waitFor(() =>
      expect(listSavedDatabases).toHaveBeenCalledWith(
        'project-1',
        'conn-1',
        expect.not.objectContaining({ password: expect.anything() }),
      ),
    )
    expect(vi.mocked(listSavedDatabases).mock.calls[0][2]).toMatchObject({
      databaseName: 'history',
      username: 'sa',
    })
    expect(await screen.findByText(/Sai username hoặc mật khẩu/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Quay lại/ }))
    expect(screen.getByLabelText(/^Tên kết nối/)).toHaveValue('Historian')
  })
})
