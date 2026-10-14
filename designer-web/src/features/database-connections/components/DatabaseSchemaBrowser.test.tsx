import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getDatabaseSchema } from '../services'
import { renderWithProviders } from '@/test/render'
import { DatabaseSchemaBrowser } from './DatabaseSchemaBrowser'

vi.mock('../services', () => ({
  getDatabaseSchema: vi.fn(),
}))

describe('DatabaseSchemaBrowser', () => {
  beforeEach(() => {
    vi.mocked(getDatabaseSchema).mockReset()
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
