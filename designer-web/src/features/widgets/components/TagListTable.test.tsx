import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { TagValuesSource } from '@/features/tags/hooks/useTagValues'
import { renderWithProviders } from '@/test/render'
import { TagListTableContext } from '../hooks/useTagListTable'
import type { DesignerWidget, TagListTableData, TagListTablePageRequest } from '../types'
import { TagTableWidget } from './DataWidgets'

const table: DesignerWidget = {
  id: 'w1',
  type: 'TAG_TABLE',
  x: 0,
  y: 0,
  width: 400,
  height: 300,
  rotation: 0,
  zIndex: 0,
  config: { rowSource: 'tags', tagFilter: 'Tag', tagColumns: ['name', 'unit', 'value'], pageSize: 2 },
  // Ignored in tag list mode.
  bindings: [{ property: 'cell_r1_v1', tagId: 'bound' }],
}

function source(total: number) {
  const page = vi.fn(async (_projectId: string, request: TagListTablePageRequest) => ({
    items: Array.from({ length: Math.min(request.limit, total - request.offset) }, (_, index) => ({
      id: `t${request.offset + index + 1}`,
      name: `Tag${request.offset + index + 1}`,
      dataType: 'DOUBLE',
      unit: '°C',
      access: 'READ',
    })),
    total,
    offset: request.offset,
    limit: request.limit,
  }))
  const data: TagListTableData = { key: 'test', page }
  return { data, page }
}

describe('TagTableWidget in tag list mode', () => {
  it('loads one page of tags at a time from the server', async () => {
    const { data, page } = source(5)
    renderWithProviders(
      <TagListTableContext.Provider value={data}>
        <TagTableWidget widget={table} projectId="p1" />
      </TagListTableContext.Provider>,
    )

    expect(await screen.findByText('Tag1')).toBeInTheDocument()
    expect(screen.getByText('Tag2')).toBeInTheDocument()
    expect(screen.queryByText('Tag3')).not.toBeInTheDocument()
    expect(screen.getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
      'Tên tag',
      'Đơn vị',
      'Giá trị',
    ])
    expect(page).toHaveBeenLastCalledWith(
      'p1',
      { widgetId: 'w1', q: 'Tag', datasourceId: undefined, offset: 0, limit: 2 },
      expect.anything(),
    )
    expect(screen.getByText('1 / 3 (5 hàng)')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }))
    expect(await screen.findByText('Tag3')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByText('Tag1')).not.toBeInTheDocument())
    expect(page).toHaveBeenLastCalledWith('p1', expect.objectContaining({ offset: 2, limit: 2 }), expect.anything())
  })

  it('reads live values of the tags on the page only', async () => {
    const { data } = source(5)
    const read = vi.fn(async (_projectId: string, tagIds: readonly string[]) => ({
      values: Object.fromEntries(
        tagIds.map((id) => [
          id,
          {
            value: 12.345,
            quality: id === 't2' ? 'Bad' : 'Good',
            timestamp: new Date().toISOString(),
            datasourceId: 'd',
          },
        ]),
      ),
      mode: 'live' as const,
      timestamp: new Date().toISOString(),
      errors: [],
    }))
    const socket = {
      onStatus: () => () => undefined,
      getStatus: () => 'unavailable',
      subscribe: vi.fn(() => () => undefined),
    } as unknown as TagValuesSource['socket']
    const live: TagListTableData = { ...data, live: { enabled: true, consumer: 'designer', source: { socket, read } } }
    const { container } = renderWithProviders(
      <TagListTableContext.Provider value={live}>
        <TagTableWidget widget={table} projectId="p1" />
      </TagListTableContext.Provider>,
    )

    await waitFor(() => expect(screen.getAllByText('12.35')).toHaveLength(2))
    expect(read).toHaveBeenCalledWith('p1', ['t1', 't2'], 'live', 'designer', expect.anything())
    // Not good quality: dimmed.
    expect(container.querySelectorAll('td.opacity-50')).toHaveLength(1)
  })

  it('says when no tag matches', async () => {
    const { data } = source(0)
    renderWithProviders(
      <TagListTableContext.Provider value={data}>
        <TagTableWidget widget={table} projectId="p1" />
      </TagListTableContext.Provider>,
    )
    expect(await screen.findByText('Không có tag nào khớp bộ lọc.')).toBeInTheDocument()
  })
})
