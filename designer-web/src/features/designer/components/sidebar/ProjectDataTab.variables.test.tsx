import userEvent from '@testing-library/user-event'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getProjectTagSummary, listProjectTagPage, readTagValues } from '@/features/tags/services'
import { listProjectVariables } from '@/features/variables/services'
import type { ProjectVariable } from '@/features/variables/types'
import { renderWithProviders } from '@/test/render'
import { DesignerProvider } from '../../stores/designer.store'
import { ProjectDataTab } from './ProjectDataTab'

vi.mock('@/features/tags/services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/tags/services')>()),
  getProjectTagSummary: vi.fn(),
  listProjectTagPage: vi.fn(),
  readTagValues: vi.fn(),
}))
vi.mock('@/features/variables/services', () => ({
  listProjectVariables: vi.fn(),
  createProjectVariable: vi.fn(),
  updateProjectVariable: vi.fn(),
  deleteProjectVariable: vi.fn(),
  writeProjectVariable: vi.fn(),
  writeRuntimeVariable: vi.fn(),
}))

const variable: ProjectVariable = {
  id: 'v1',
  projectId: 'p1',
  datasourceId: 'internal',
  name: 'weather',
  dataType: 'JSON',
  scope: 'PROJECT',
  access: 'READ_WRITE',
  createdAt: '2026-10-13T00:00:00.000Z',
  updatedAt: '2026-10-13T00:00:00.000Z',
}

beforeEach(() => {
  vi.mocked(listProjectVariables).mockResolvedValue([variable])
  vi.mocked(getProjectTagSummary).mockResolvedValue({
    total: 1,
    matched: 1,
    groups: [{ datasourceId: 'internal', name: 'Internal variables', count: 1 }],
  })
  vi.mocked(listProjectTagPage).mockResolvedValue({
    items: [
      {
        id: 'v1',
        datasourceId: 'internal',
        externalId: 'weather',
        name: 'weather',
        address: 'weather',
        dataType: 'JSON',
        access: 'READ_WRITE',
      },
    ],
    total: 1,
    offset: 0,
    limit: 200,
  })
  vi.mocked(readTagValues).mockResolvedValue({
    projectId: 'p1',
    mode: 'live',
    consumer: 'designer',
    timestamp: '2026-10-13T00:00:00.000Z',
    values: { v1: { value: { temp: 31 }, quality: 'Good', timestamp: '2026-10-13T00:00:00.000Z' } },
    errors: [],
  } as never)
})

function renderTab() {
  return renderWithProviders(
    <DesignerProvider initial={{ screen: { id: 's1', name: 'Main', width: 800, height: 600 } }}>
      <ProjectDataTab projectId="p1" canEdit />
    </DesignerProvider>,
  )
}

describe('ProjectDataTab internal variables', () => {
  it('lists variables with the other tags and opens the create form', async () => {
    renderTab()
    expect(await screen.findByRole('button', { name: 'Kết nối Biến nội bộ' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Tạo biến nội bộ' }))
    expect(await screen.findByRole('dialog', { name: 'Tạo biến nội bộ' })).toBeInTheDocument()
  })

  it('shows the variable value in its row and edits it from the three-dot menu', async () => {
    renderTab()
    await waitFor(() => expect(document.querySelector('[data-tag-value="v1"]')).toHaveTextContent('{"temp":31}'))
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Thao tác với weather' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Sửa thông tin' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('lists internal variables before the connections, whatever the server order', async () => {
    vi.mocked(getProjectTagSummary).mockResolvedValue({
      total: 2,
      matched: 2,
      groups: [
        { datasourceId: 'ds-a', name: 'A connection', count: 1 },
        { datasourceId: 'internal', name: 'Internal variables', count: 1 },
      ],
    })
    renderTab()
    await screen.findByRole('button', { name: 'Kết nối Biến nội bộ' })
    const headers = screen
      .getAllByRole('button', { name: /^Kết nối / })
      .map((button) => button.getAttribute('aria-label'))
    expect(headers).toEqual(['Kết nối Biến nội bộ', 'Kết nối A connection'])
  })
})
