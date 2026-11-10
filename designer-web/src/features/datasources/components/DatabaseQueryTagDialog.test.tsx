import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { createTag, listProjectTags } from '@/features/tags/services'
import {
  executeDatabaseQuery,
  listDatabaseConnections,
} from '@/features/database-connections/services/database-connection.service'
import { createDatasource, deleteDatasource, updateDatasource } from '../services'
import type { Datasource } from '../types'
import type { Tag } from '@/features/tags/types'
import { DatabaseQueryTagDialog } from './DatabaseQueryTagDialog'

vi.mock('../services', async (original) => ({
  ...(await original<typeof import('../services')>()),
  createDatasource: vi.fn(),
  updateDatasource: vi.fn(),
  deleteDatasource: vi.fn(),
}))
vi.mock('@/features/tags/services', async (original) => ({
  ...(await original<typeof import('@/features/tags/services')>()),
  createTag: vi.fn(),
  listProjectTags: vi.fn(),
}))
vi.mock('@/features/database-connections/services/database-connection.service', () => ({
  executeDatabaseQuery: vi.fn(),
  listDatabaseConnections: vi.fn(),
}))

const datasource: Datasource = {
  id: 'ds',
  projectId: 'p',
  externalId: 'q',
  name: 'furnace',
  type: 'DATABASE_QUERY',
  config: { connectionId: 'db', sql: 'SELECT line, temp FROM furnace', keyColumn: 'line', pollIntervalMs: 5000 },
}
const tag: Tag = {
  id: 'tag',
  datasourceId: 'ds',
  externalId: 'L%2F1/temp',
  address: 'L%2F1/temp',
  name: 'furnace.L_1.temp',
  dataType: 'Double',
  access: 'READ',
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(listProjectTags).mockResolvedValue([])
  vi.mocked(listDatabaseConnections).mockResolvedValue({
    items: [{ id: 'db', name: 'MES' }],
    total: 1,
    offset: 0,
    limit: 100,
  } as never)
  vi.mocked(updateDatasource).mockResolvedValue(datasource)
  vi.mocked(createDatasource).mockResolvedValue(datasource)
  vi.mocked(createTag).mockResolvedValue(tag)
  vi.mocked(executeDatabaseQuery).mockResolvedValue({
    success: true,
    columns: [
      { key: 'line', name: 'line', type: 'string' },
      { key: 'temp', name: 'temp', type: 'number' },
    ],
    rows: [{ line: 'L/1', temp: 812 }],
    rowCount: 1,
    truncated: false,
    durationMs: 1,
    executedAt: '',
  })
})

describe('DatabaseQueryTagDialog', () => {
  it('runs a query, creates the cell tag and picks it; key column has no attach button', async () => {
    const onPickTag = vi.fn()
    const onClose = vi.fn()
    renderWithProviders(
      <DatabaseQueryTagDialog projectId="p" datasource={datasource} onPickTag={onPickTag} onClose={onClose} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Chạy' }))
    expect(await screen.findByText('812')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Gắn tag L/1 / line' })).not.toBeInTheDocument()
    const button = screen.getByRole('button', { name: 'Gắn tag L/1 / temp' })
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)
    await waitFor(() => expect(onPickTag).toHaveBeenCalledWith(tag))
    expect(createTag).toHaveBeenCalledWith(
      expect.objectContaining({ datasourceId: 'ds', address: 'L%2F1/temp', access: 'READ', dataType: 'Double' }),
    )
    expect(onClose).toHaveBeenCalledTimes(1)
  })
  it('reuses an existing cell tag', async () => {
    vi.mocked(listProjectTags).mockResolvedValue([tag])
    const onPickTag = vi.fn()
    renderWithProviders(
      <DatabaseQueryTagDialog projectId="p" datasource={datasource} onPickTag={onPickTag} onClose={vi.fn()} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Chạy' }))
    const button = await screen.findByRole('button', { name: 'Gắn tag L/1 / temp' })
    await waitFor(() => expect(button).toBeEnabled())
    fireEvent.click(button)
    await waitFor(() => expect(onPickTag).toHaveBeenCalledWith(tag))
    expect(createTag).not.toHaveBeenCalled()
  })
  it('opens a saved query with its result; without a widget it edits and deletes, never attaches', async () => {
    vi.mocked(deleteDatasource).mockResolvedValue(datasource)
    const onClose = vi.fn()
    renderWithProviders(<DatabaseQueryTagDialog projectId="p" datasource={datasource} onClose={onClose} />)
    expect(await screen.findByText('812')).toBeInTheDocument()
    expect(executeDatabaseQuery).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button', { name: /Gắn tag/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xóa' }))
    expect(deleteDatasource).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('button', { name: 'Xóa', hidden: false }))
    await waitFor(() => expect(deleteDatasource).toHaveBeenCalledWith('p', 'ds'))
    await waitFor(() => expect(onClose).toHaveBeenCalled())
  })
  it('saves the poll interval typed by the user', async () => {
    renderWithProviders(<DatabaseQueryTagDialog projectId="p" datasource={datasource} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }))
    const interval = screen.getByLabelText('Chu kỳ (ms)')
    expect(interval).toHaveValue(5000)
    expect(await screen.findByText('812')).toBeInTheDocument()
    fireEvent.change(interval, { target: { value: '2000' } })
    const save = screen.getByRole('button', { name: 'Lưu' })
    await waitFor(() => expect(save).toBeEnabled())
    fireEvent.click(save)
    await waitFor(() => expect(updateDatasource).toHaveBeenCalled())
    expect(vi.mocked(updateDatasource).mock.calls[0][2]).toEqual(
      expect.objectContaining({ config: expect.objectContaining({ pollIntervalMs: 2000 }) }),
    )
  })
  it('selects the only connection of the project', async () => {
    renderWithProviders(
      <DatabaseQueryTagDialog projectId="p" datasource={null} onPickTag={vi.fn()} onClose={vi.fn()} />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cài đặt' }))
    expect(await screen.findByText('MES')).toBeInTheDocument()
  })
})
