import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getProjectTagSummary, listProjectTagPage } from '@/features/tags/services'
import type { TagListItem, TagListPageParams } from '@/features/tags/types'
import { renderWithProviders } from '@/test/render'
import { DesignerProvider } from '../../stores/designer.store'
import { ProjectDataTab } from './ProjectDataTab'

const TAG_COUNT = 50_000

/** Server-side tags: the browser only ever receives the requested pages. */
const allTags: TagListItem[] = Array.from({ length: TAG_COUNT }, (_, index) => ({
  id: `tag-${index}`,
  datasourceId: 'ds-1',
  externalId: `ns=2;s=Tag${index + 1}`,
  name: `Load.Tag${String(index + 1).padStart(5, '0')}`,
  dataType: 'DOUBLE',
  address: `ns=2;s=FineSimulator.Load.Tag${index + 1}`,
}))
const matching = (q?: string) =>
  q ? allTags.filter((tag) => tag.name.toLowerCase().includes(q.toLowerCase())) : allTags

vi.mock('@/features/tags/services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/tags/services')>()),
  getProjectTagSummary: vi.fn(),
  listProjectTagPage: vi.fn(),
}))

beforeEach(() => {
  vi.mocked(getProjectTagSummary).mockImplementation((_projectId: string, q?: string) => {
    const matched = matching(q).length
    return Promise.resolve({
      total: TAG_COUNT,
      matched,
      groups: matched ? [{ datasourceId: 'ds-1', name: 'Simulator', count: matched }] : [],
    })
  })
  vi.mocked(listProjectTagPage).mockImplementation((_projectId: string, params: TagListPageParams) => {
    const tags = matching(params.q)
    return Promise.resolve({
      items: tags.slice(params.offset, params.offset + params.limit),
      total: tags.length,
      offset: params.offset,
      limit: params.limit,
    })
  })
})

function renderTab() {
  return renderWithProviders(
    <DesignerProvider initial={{ screen: { id: 's1', name: 'Main', width: 800, height: 600 } }}>
      <ProjectDataTab projectId="p1" />
    </DesignerProvider>,
  )
}

const rows = () => screen.queryAllByTitle('Kéo biến vào canvas để liên kết hoặc tạo widget hiển thị')

describe('ProjectDataTab with many tags', () => {
  it('lays out 50k tags from the summary and loads only the pages on screen', async () => {
    renderTab()
    const header = await screen.findByRole('button', { name: 'Kết nối Simulator' })
    expect(header).toHaveTextContent((50_000).toLocaleString())
    await waitFor(() => expect(rows()[0]).toHaveTextContent('Load.Tag00001'))
    expect(rows().length).toBeLessThan(40)
    expect(listProjectTagPage).toHaveBeenCalledTimes(1)
    expect(vi.mocked(listProjectTagPage).mock.calls[0][1]).toEqual({
      q: undefined,
      datasourceId: 'ds-1',
      offset: 0,
      limit: 200,
    })

    // Scrolling far down requests the page under the new rows, not everything before it.
    const list = header.parentElement!.parentElement!
    fireEvent.scroll(list, { target: { scrollTop: 40 * 30_000 } })
    await waitFor(() => expect(screen.getByText('Load.Tag30000')).toBeInTheDocument())
    expect(rows().length).toBeLessThan(40)
    const offsets = vi.mocked(listProjectTagPage).mock.calls.map(([, params]) => params.offset)
    expect(offsets).toContain(29_800)
    expect(offsets.length).toBeLessThan(5)
  })

  it('searches on the server', async () => {
    renderTab()
    await screen.findByRole('button', { name: 'Kết nối Simulator' })
    fireEvent.change(screen.getByLabelText('Tìm kiếm biến'), { target: { value: 'tag4999' } })
    // Tag49990..Tag49999 (names are zero-padded, so Tag04999 does not match).
    await waitFor(() => expect(screen.getByRole('button', { name: 'Kết nối Simulator' })).toHaveTextContent(/10$/))
    expect(getProjectTagSummary).toHaveBeenLastCalledWith('p1', 'tag4999', expect.anything())
    await waitFor(() => expect(screen.getByText('Load.Tag49999')).toBeInTheDocument())
  })

  it('shows the empty search result', async () => {
    renderTab()
    await screen.findByRole('button', { name: 'Kết nối Simulator' })
    fireEvent.change(screen.getByLabelText('Tìm kiếm biến'), { target: { value: 'nothing' } })
    expect(await screen.findByText('Không tìm thấy biến phù hợp với "nothing"')).toBeInTheDocument()
  })
})
