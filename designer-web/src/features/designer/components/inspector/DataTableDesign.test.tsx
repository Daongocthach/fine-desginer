import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { executeDatabaseQuery, listDatabaseConnections } from '@/features/database-connections/services'
import type { DatabaseConnection } from '@/features/database-connections/types'
import { getProject } from '@/features/projects/services'
import type { Project } from '@/features/projects/types'
import type { DesignerWidget } from '@/features/widgets/types'
import { renderWithProviders } from '@/test/render'
import { DataTableDesign } from './DataTableDesign'

vi.mock('@/features/projects/services', () => ({ getProject: vi.fn() }))
vi.mock('@/features/database-connections/services', () => ({
  listDatabaseConnections: vi.fn(),
  executeDatabaseQuery: vi.fn(),
  createDatabaseConnection: vi.fn(),
  updateDatabaseConnection: vi.fn(),
  deleteDatabaseConnection: vi.fn(),
  testDraftDatabaseConnection: vi.fn(),
  testSavedDatabaseConnection: vi.fn(),
}))

const CONNECTION = '00000000-0000-4000-8000-0000000000c1'

const connection = {
  id: CONNECTION,
  projectId: 'project-1',
  name: 'Historian',
  type: 'POSTGRESQL',
} as DatabaseConnection

function widget(config: Record<string, unknown> = {}): DesignerWidget {
  return {
    id: 'table-1',
    type: 'DATA_TABLE',
    x: 0,
    y: 0,
    width: 600,
    height: 300,
    rotation: 0,
    zIndex: 0,
    config: { dataConnectionId: CONNECTION, dataQuery: 'SELECT id, name FROM lines', ...config },
  }
}

function renderDesign(config: Record<string, unknown> = {}) {
  const onConfigChange = vi.fn()
  renderWithProviders(
    <DataTableDesign
      widget={widget(config)}
      projectId="project-1"
      onConfigChange={onConfigChange}
      layout={null}
      appearance={null}
      effects={null}
    />,
  )
  return { onConfigChange }
}

describe('DataTableDesign', () => {
  beforeEach(() => {
    vi.mocked(listDatabaseConnections).mockResolvedValue({ items: [connection], total: 1, offset: 0, limit: 100 })
    vi.mocked(getProject).mockResolvedValue({ id: 'project-1', accessPermission: 'EDIT' } as Project)
    vi.mocked(executeDatabaseQuery).mockReset()
  })

  it('runs the query and merges the result columns into the existing settings', async () => {
    vi.mocked(executeDatabaseQuery).mockResolvedValue({
      success: true,
      columns: [
        { key: 'id', name: 'id', type: 'number' },
        { key: 'name', name: 'name', type: 'string' },
      ],
      rows: [{ id: 1, name: 'Line A' }],
      rowCount: 1,
      truncated: false,
      durationMs: 4,
      executedAt: '2026-10-07T00:00:00.000Z',
    })
    const { onConfigChange } = renderDesign({
      dataMaxRows: 50,
      dataColumns: [{ key: 'name', label: 'Tên', visible: false, align: 'center' }],
    })

    fireEvent.click(await screen.findByRole('button', { name: 'Chạy thử & tải cột' }))

    await waitFor(() =>
      expect(onConfigChange).toHaveBeenCalledWith({
        dataColumns: [
          { key: 'id', label: 'id', visible: true, align: 'right' },
          { key: 'name', label: 'Tên', visible: false, align: 'center' },
        ],
        dataPreview: {
          columns: [
            { key: 'id', name: 'id', type: 'number' },
            { key: 'name', name: 'name', type: 'string' },
          ],
          rows: [{ id: 1, name: 'Line A' }],
        },
      }),
    )
    expect(executeDatabaseQuery).toHaveBeenCalledWith('project-1', CONNECTION, {
      query: 'SELECT id, name FROM lines',
      maxRows: 50,
    })
    expect(screen.getByRole('status')).toHaveTextContent('1 dòng, 2 cột trong 4 ms.')
  })

  it('shows why a query was refused and keeps the columns', async () => {
    vi.mocked(executeDatabaseQuery).mockResolvedValue({
      success: false,
      columns: [],
      rows: [],
      rowCount: 0,
      truncated: false,
      durationMs: 0,
      executedAt: '2026-10-07T00:00:00.000Z',
      errorCode: 'INVALID_QUERY',
      detail: 'Only one statement is allowed',
      invalidReason: 'MULTIPLE_STATEMENTS',
    })
    const { onConfigChange } = renderDesign()
    fireEvent.click(await screen.findByRole('button', { name: 'Chạy thử & tải cột' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chỉ được viết một câu lệnh. Bỏ dấu ";" ở giữa hoặc thử từng câu một.',
    )
    expect(onConfigChange).not.toHaveBeenCalled()
  })

  it('hides the run button for viewers', async () => {
    vi.mocked(getProject).mockResolvedValue({ id: 'project-1', accessPermission: 'VIEW' } as Project)
    renderDesign()
    await waitFor(() => expect(getProject).toHaveBeenCalled())
    await screen.findByText('Câu lệnh SQL')
    expect(screen.queryByRole('button', { name: 'Chạy thử & tải cột' })).not.toBeInTheDocument()
  })
})
