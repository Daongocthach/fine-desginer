import { fireEvent, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getProjectTagSummary, listProjectTagPage, readTagValues } from '@/features/tags/services'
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
  readTagValues: vi.fn(),
}))

beforeEach(() => {
  vi.mocked(readTagValues).mockImplementation(async (_projectId, tagIds) => ({
    mode: 'live',
    timestamp: '2026-10-14T00:00:00Z',
    errors: [],
    values: Object.fromEntries(
      tagIds.map((id) => [
        id,
        {
          value: Number(id.replace('tag-', '')),
          quality: 'Good',
          timestamp: '2026-10-14T00:00:00Z',
          datasourceId: 'ds-1',
        },
      ]),
    ),
  }))
  vi.mocked(getProjectTagSummary).mockImplementation((_projectId: string, q?: string) => {
    const matched = matching(q).length
    return Promise.resolve({
      total: TAG_COUNT,
      matched,
      groups: matched ? [{ datasourceId: 'ds-1', name: 'Simulator', type: 'MODBUS_TCP', count: matched }] : [],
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

const rows = () => Array.from(document.querySelectorAll<HTMLElement>('[data-tag-row]'))

// Rendering 50k tags is slow on a busy machine (e.g. other test suites running
// in parallel): async queries get more than the 1 s default, tests more than 5 s.
const SLOW = { timeout: 5_000 }

describe('ProjectDataTab with many tags', { timeout: 20_000 }, () => {
  it('lays out 50k tags from the summary and loads only the pages on screen', async () => {
    renderTab()
    const header = await screen.findByRole('button', { name: 'Kết nối Simulator' }, SLOW)
    expect(header).toHaveTextContent((50_000).toLocaleString())
    expect(header.querySelector('[data-group-protocol]')).toHaveTextContent('Modbus TCP')
    await waitFor(() => expect(rows()[0]).toHaveTextContent('Load.Tag00001'), SLOW)
    expect(document.querySelector('[data-tag-source]')).toBeNull()
    expect(rows().length).toBeLessThan(40)
    await waitFor(() => expect(document.querySelector('[data-tag-value="tag-0"]')).toHaveTextContent('0'), SLOW)
    const requestedIds = vi.mocked(readTagValues).mock.calls.at(-1)![1]
    expect(requestedIds.length).toBeLessThan(40)
    expect(requestedIds).not.toContain('tag-49999')
    expect(listProjectTagPage).toHaveBeenCalledTimes(1)
    expect(vi.mocked(listProjectTagPage).mock.calls[0][1]).toEqual({
      q: undefined,
      datasourceId: 'ds-1',
      offset: 0,
      limit: 200,
    })

    // Scrolling far down requests the page under the new rows, not everything before it.
    const list = header.closest<HTMLElement>('[aria-busy]')!
    fireEvent.scroll(list, { target: { scrollTop: 32 * 30_000 } })
    await waitFor(() => expect(screen.getByText('Load.Tag30000')).toBeInTheDocument(), SLOW)
    // The connection stays named at the top while its tags scroll, with one header per group.
    expect(document.querySelector('[data-pinned-group]')).toHaveTextContent('Simulator')
    expect(screen.getAllByRole('button', { name: 'Kết nối Simulator' })).toHaveLength(1)
    expect(rows().length).toBeLessThan(40)
    const offsets = vi.mocked(listProjectTagPage).mock.calls.map(([, params]) => params.offset)
    expect(offsets).toContain(29_800)
    expect(offsets.length).toBeLessThan(5)
    await waitFor(() => expect(document.querySelector('[data-tag-value="tag-29999"]')).toHaveTextContent('29999'), SLOW)
    expect(vi.mocked(readTagValues).mock.calls.at(-1)![1].length).toBeLessThan(40)
  })

  it('keeps false and null values and marks bad readings as unavailable', async () => {
    vi.mocked(readTagValues).mockResolvedValue({
      mode: 'live',
      timestamp: '',
      errors: [],
      values: {
        'tag-0': { value: false, quality: 'Good', timestamp: '', datasourceId: 'ds-1' },
        'tag-1': { value: null, quality: 'Good', timestamp: '', datasourceId: 'ds-1' },
        'tag-2': { value: 999, quality: 'Bad', timestamp: '', datasourceId: 'ds-1' },
      },
    })
    renderTab()
    await waitFor(() => expect(document.querySelector('[data-tag-value="tag-0"]')).toHaveTextContent('false'), SLOW)
    expect(document.querySelector('[data-tag-value="tag-1"]')).toHaveTextContent('null')
    expect(document.querySelector('[data-tag-value="tag-2"]')).toHaveTextContent('—')
  })

  it('searches on the server', async () => {
    renderTab()
    await screen.findByRole('button', { name: 'Kết nối Simulator' }, SLOW)
    fireEvent.change(screen.getByLabelText('Tìm kiếm biến'), { target: { value: 'tag4999' } })
    // Tag49990..Tag49999 (names are zero-padded, so Tag04999 does not match).
    await waitFor(
      () => expect(screen.getByRole('button', { name: 'Kết nối Simulator' })).toHaveTextContent(/\(10\)$/),
      SLOW,
    )
    expect(getProjectTagSummary).toHaveBeenLastCalledWith('p1', 'tag4999', expect.anything(), undefined)
    await waitFor(() => expect(screen.getByText('Load.Tag49999')).toBeInTheDocument(), SLOW)
    // Search results name their connection after the tag name.
    expect(document.querySelector('[data-tag-row="tag-49998"] [data-tag-source]')).toHaveTextContent('Simulator')
  })

  it('shows the empty search result', async () => {
    renderTab()
    await screen.findByRole('button', { name: 'Kết nối Simulator' }, SLOW)
    fireEvent.change(screen.getByLabelText('Tìm kiếm biến'), { target: { value: 'nothing' } })
    expect(await screen.findByText('Không tìm thấy biến phù hợp với "nothing"', undefined, SLOW)).toBeInTheDocument()
  })
})
