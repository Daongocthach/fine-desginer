import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getDatabaseSchema, executeDatabaseQuery } from '../services'
import { renderWithProviders } from '@/test/render'
import { DatabaseSchemaBrowser } from './DatabaseSchemaBrowser'

vi.mock('../services', () => ({
  getDatabaseSchema: vi.fn(),
  executeDatabaseQuery: vi.fn(),
}))

describe('DatabaseSchemaBrowser', () => {
  beforeEach(() => {
    vi.mocked(getDatabaseSchema).mockReset()
    vi.mocked(executeDatabaseQuery).mockReset()
    vi.mocked(getDatabaseSchema).mockResolvedValue({
      success: true,
      durationMs: 1,
      truncated: false,
      message: 'ok',
      tables: [
        { schema: 'dbo', name: 'Tank', kind: 'TABLE', columns: [{ name: 'Id', dataType: 'int', nullable: false }] },
      ],
    })
    vi.mocked(executeDatabaseQuery).mockResolvedValue({
      success: true,
      columns: [{ key: 'Id', name: 'Id' }],
      rows: [{ Id: 42 }],
      rowCount: 1,
      truncated: false,
      durationMs: 2,
      executedAt: '',
    })
  })

  it('lists the tables and opens one to show its columns', async () => {
    vi.mocked(getDatabaseSchema).mockResolvedValue({
      success: true,
      durationMs: 8,
      truncated: false,
      message: 'ok',
      tables: [
        {
          schema: 'dbo',
          name: 'Tank',
          kind: 'TABLE',
          columns: [
            { name: 'Id', dataType: 'int', nullable: false },
            { name: 'Level', dataType: 'float', nullable: true },
          ],
        },
        {
          schema: 'dbo',
          name: 'TankView',
          kind: 'VIEW',
          columns: [{ name: 'Level', dataType: 'float', nullable: true }],
        },
      ],
    })
    renderWithProviders(<DatabaseSchemaBrowser projectId="project-1" connectionId="conn-1" />)

    expect(await screen.findByText('1 bảng · 1 view')).toBeInTheDocument()
    expect(getDatabaseSchema).toHaveBeenCalledWith('project-1', 'conn-1', expect.any(AbortSignal))
    expect(screen.queryByText('Id')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /^Bảng dbo\.Tank,/ }))
    expect(screen.getByText('Id')).toBeInTheDocument()
    expect(screen.getByText('int')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Tìm bảng hoặc cột'), { target: { value: 'tankview' } })
    await waitFor(() => expect(screen.queryByText('Id')).not.toBeInTheDocument())
    expect(screen.getByText('TankView')).toBeInTheDocument()
  })

  it('runs SELECT 100 from the table context menu and displays the results', async () => {
    renderWithProviders(<DatabaseSchemaBrowser projectId="p" connectionId="c" databaseType="SQL_SERVER" />)
    fireEvent.contextMenu(await screen.findByRole('button', { name: /^Bảng dbo.Tank,/ }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'SELECT 100 dòng' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(await screen.findByText('42')).toBeInTheDocument()
    expect(executeDatabaseQuery).toHaveBeenCalledTimes(1)
    expect(executeDatabaseQuery).toHaveBeenCalledWith('p', 'c', {
      query: 'SELECT TOP (100) * FROM [dbo].[Tank];',
      maxRows: 100,
    })
  })

  it('opens an editable SELECT without executing until Run is clicked', async () => {
    renderWithProviders(<DatabaseSchemaBrowser projectId="p" connectionId="c" databaseType="MYSQL" />)
    fireEvent.keyDown(await screen.findByRole('button', { name: /^Bảng dbo.Tank,/ }), { key: 'F10', shiftKey: true })
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Mở câu SELECT để chỉnh sửa' }))
    const editor = await screen.findByLabelText('SQL')
    expect(editor).toHaveValue('SELECT * FROM `dbo`.`Tank` LIMIT 100;')
    expect(executeDatabaseQuery).not.toHaveBeenCalled()
    fireEvent.change(editor, { target: { value: 'SELECT Id FROM `dbo`.`Tank` LIMIT 10;' } })
    fireEvent.click(screen.getByRole('button', { name: 'Chạy truy vấn' }))
    expect(await screen.findByText('42')).toBeInTheDocument()
    expect(executeDatabaseQuery).toHaveBeenCalledWith('p', 'c', {
      query: 'SELECT Id FROM `dbo`.`Tank` LIMIT 10;',
      maxRows: 100,
    })
  })

  it('shows query failures without stale results', async () => {
    vi.mocked(executeDatabaseQuery).mockResolvedValue({
      success: false,
      columns: [],
      rows: [],
      rowCount: 0,
      truncated: false,
      durationMs: 1,
      executedAt: '',
      detail: 'Table access denied',
    })
    renderWithProviders(<DatabaseSchemaBrowser projectId="p" connectionId="c" />)
    fireEvent.contextMenu(await screen.findByRole('button', { name: /^Bảng dbo.Tank,/ }))
    fireEvent.click(await screen.findByRole('menuitem', { name: 'SELECT 500 dòng' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Table access denied')
    expect(executeDatabaseQuery).toHaveBeenCalledWith('p', 'c', {
      query: 'SELECT * FROM "dbo"."Tank" LIMIT 500;',
      maxRows: 500,
    })
    expect(screen.queryByText('42')).not.toBeInTheDocument()
  })

  it('shows the database error', async () => {
    vi.mocked(getDatabaseSchema).mockResolvedValue({
      success: false,
      durationMs: 3,
      truncated: false,
      tables: [],
      errorCode: 'AUTH_FAILED',
      message: 'auth',
    })
    renderWithProviders(<DatabaseSchemaBrowser projectId="project-1" connectionId="conn-1" />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Sai username hoặc mật khẩu')
  })
})
