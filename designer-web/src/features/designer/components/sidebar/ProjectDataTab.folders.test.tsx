import userEvent from '@testing-library/user-event'
import { screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getProjectTagSummary, listProjectTagPage, readTagValues } from '@/features/tags/services'
import type { TagListItem } from '@/features/tags/types'
import { listProjectVariables } from '@/features/variables/services'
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

const NAMES = ['sandcore_token', 'sET1Applied', 'sET1Layout', 'sET1Mold', 'sET2Applied', 'sET2Layout']
const items: TagListItem[] = NAMES.map((name, index) => ({
  id: `v${index}`,
  datasourceId: 'internal',
  externalId: name,
  name,
  address: name,
  dataType: 'STRING',
  access: 'READ_WRITE',
}))

beforeEach(() => {
  vi.mocked(listProjectVariables).mockResolvedValue([
    {
      id: 'v0',
      projectId: 'p1',
      datasourceId: 'internal',
      name: 'sandcore_token',
      dataType: 'STRING',
      scope: 'PROJECT',
      access: 'READ_WRITE',
      createdAt: '2026-10-13T00:00:00.000Z',
      updatedAt: '2026-10-13T00:00:00.000Z',
    },
  ])
  vi.mocked(getProjectTagSummary).mockResolvedValue({
    total: items.length,
    matched: items.length,
    groups: [{ datasourceId: 'internal', name: 'Internal variables', type: 'INTERNAL', count: items.length }],
  })
  vi.mocked(listProjectTagPage).mockResolvedValue({ items, total: items.length, offset: 0, limit: 200 })
  vi.mocked(readTagValues).mockResolvedValue({ mode: 'live', timestamp: '', values: {}, errors: [] } as never)
})

function renderTab() {
  return renderWithProviders(
    <DesignerProvider initial={{ screen: { id: 's1', name: 'Main', width: 800, height: 600 } }}>
      <ProjectDataTab projectId="p1" />
    </DesignerProvider>,
  )
}

const rows = () => Array.from(document.querySelectorAll<HTMLElement>('[data-tag-row]'))

describe('ProjectDataTab folders and usage filter', () => {
  it('groups tags sharing a name prefix into closed folders that open on click', async () => {
    renderTab()
    const folder = await screen.findByRole('button', { name: 'Thư mục sET1, 3 biến' })
    expect(folder).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('button', { name: 'Thư mục sET2, 2 biến' })).toBeInTheDocument()
    // Only the loose tag is a row while the folders are closed.
    expect(rows().map((row) => row.textContent)).toEqual([expect.stringContaining('sandcore_token')])

    await userEvent.setup().click(folder)
    await waitFor(() => expect(rows()).toHaveLength(4))
    expect(screen.getByText('Applied')).toBeInTheDocument()
    expect(screen.getByText('Mold')).toBeInTheDocument()
    expect(document.querySelector('[data-tag-row="v3"]')).toHaveClass('pl-[30px]')
  })

  it('drops the repeated source header on the internal tab', async () => {
    renderTab()
    await screen.findByRole('button', { name: 'Kết nối Biến nội bộ' })
    await userEvent.setup().click(screen.getByRole('tab', { name: /Biến nội bộ/ }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Kết nối Biến nội bộ' })).toBeNull())
    expect(await screen.findByRole('button', { name: 'Thư mục sET1, 3 biến' })).toBeInTheDocument()
  })

  it('asks the server for used tags only and shows the filter as active', async () => {
    const user = userEvent.setup()
    renderTab()
    await screen.findByRole('button', { name: 'Kết nối Biến nội bộ' })
    await user.click(screen.getByRole('button', { name: 'Lọc theo sử dụng' }))
    await user.click(await screen.findByRole('menuitemradio', { name: 'Đang dùng trên màn hình' }))
    await waitFor(() =>
      expect(getProjectTagSummary).toHaveBeenLastCalledWith('p1', undefined, expect.anything(), 'used'),
    )
    await waitFor(() =>
      expect(listProjectTagPage).toHaveBeenLastCalledWith(
        'p1',
        expect.objectContaining({ usage: 'used', datasourceId: 'internal' }),
        expect.anything(),
      ),
    )
    expect(document.querySelector('[data-usage-filter="used"]')).toBeInTheDocument()
  })
})
