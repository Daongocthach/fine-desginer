import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Tag } from '@/features/tags/types'
import { renderWithProviders } from '@/test/render'
import { DesignerProvider } from '../../stores/designer.store'
import { ProjectDataTab } from './ProjectDataTab'

const TAG_COUNT = 50_000

vi.mock('@/features/tags/services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/tags/services')>()),
  listProjectTags: vi.fn(() =>
    Promise.resolve(
      Array.from(
        { length: TAG_COUNT },
        (_, index) =>
          ({
            id: `tag-${index}`,
            projectId: 'p1',
            datasourceId: 'ds-1',
            name: `Load.Tag${String(index + 1).padStart(5, '0')}`,
            dataType: 'DOUBLE',
            address: `ns=2;s=FineSimulator.Load.Tag${index + 1}`,
          }) as unknown as Tag,
      ),
    ),
  ),
}))
vi.mock('@/features/datasources/services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/datasources/services')>()),
  listProjectDatasources: vi.fn(() => Promise.resolve([{ id: 'ds-1', name: 'Simulator' }])),
}))

function renderTab() {
  return renderWithProviders(
    <DesignerProvider initial={{ screen: { id: 's1', name: 'Main', width: 800, height: 600 } }}>
      <ProjectDataTab projectId="p1" />
    </DesignerProvider>,
  )
}

describe('ProjectDataTab with many tags', () => {
  it('lists every tag of a 50k-tag connection but mounts only the visible rows', async () => {
    renderTab()
    const header = await screen.findByRole('button', { name: 'Kết nối Simulator' })
    expect(header).toHaveTextContent((50_000).toLocaleString())
    const rows = () => screen.getAllByTitle('Kéo biến vào canvas để liên kết hoặc tạo widget hiển thị')
    expect(rows().length).toBeLessThan(40)

    // No "first 100" cap: scrolling far down shows tags deep in the list.
    const list = header.parentElement!.parentElement!
    fireEvent.scroll(list, { target: { scrollTop: 40 * 30_000 } })
    await waitFor(() => expect(screen.getByText('Load.Tag30000')).toBeInTheDocument())
    expect(rows().length).toBeLessThan(40)
  })

  it('filters 50k tags by search', async () => {
    renderTab()
    await screen.findByRole('button', { name: 'Kết nối Simulator' })
    fireEvent.change(screen.getByLabelText('Tìm kiếm biến'), { target: { value: 'tag4999' } })
    // Tag49990..Tag49999 (names are zero-padded, so Tag04999 does not match).
    await waitFor(() => expect(screen.getByRole('button', { name: 'Kết nối Simulator' })).toHaveTextContent(/10$/))
    expect(screen.getByText('Load.Tag49999')).toBeInTheDocument()
  })
})
