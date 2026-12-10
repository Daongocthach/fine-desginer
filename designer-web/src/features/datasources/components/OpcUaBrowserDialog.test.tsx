import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { browseOpcUa, readOpcUaNodes } from '../services'
import { createTag, listProjectTags } from '@/features/tags/services'
import type { Datasource, OpcUaBrowseNode } from '../types'
import { OpcUaBrowserDialog } from './OpcUaBrowserDialog'

/** Stand-in for the node value socket: pushes the value of every watched node at once. */
const fakeSocket = vi.hoisted(() => ({
  status: 'open' as 'open' | 'unavailable',
  watched: [] as string[][],
  onStatus: () => () => undefined,
  getStatus: () => fakeSocket.status,
  watch: (
    _projectId: string,
    _datasourceId: string,
    nodeIds: readonly string[],
    handlers: { onValues: (values: unknown[]) => void },
  ): (() => void) => {
    fakeSocket.watched.push([...nodeIds])
    handlers.onValues(
      nodeIds.map((nodeId) => ({
        nodeId,
        value: nodeId.endsWith('Temperature') ? 21.5 : null,
        quality: nodeId.endsWith('Running') ? 'BadNodeIdUnknown' : 'Good',
        timestamp: '2026-10-03T00:00:00.000Z',
      })),
    )
    return () => undefined
  },
}))

vi.mock('../services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services')>()),
  browseOpcUa: vi.fn(),
  readOpcUaNodes: vi.fn(),
  nodeValuesSocket: fakeSocket,
}))
vi.mock('@/features/tags/services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/tags/services')>()),
  listProjectTags: vi.fn(() => Promise.resolve([])),
  createTag: vi.fn(),
}))

const LOAD_COUNT = 50_000
const datasource = { id: 'ds-1', name: 'Simulator', type: 'OPC_UA' } as Datasource
const variable = (name: string, extra: Partial<OpcUaBrowseNode> = {}): OpcUaBrowseNode => ({
  nodeId: `ns=2;s=${name}`,
  browseName: `2:${name}`,
  displayName: name,
  nodeClass: 'Variable',
  dataType: 'Double',
  readable: true,
  writable: true,
  hasChildren: false,
  ...extra,
})
const loadFolder: OpcUaBrowseNode = {
  nodeId: 'ns=2;s=Load',
  browseName: '2:Load',
  displayName: 'Load',
  nodeClass: 'Object',
  hasChildren: true,
}

beforeEach(() => {
  vi.mocked(listProjectTags).mockResolvedValue([])
  vi.mocked(createTag).mockResolvedValue({ id: 'new-tag' } as never)
  fakeSocket.status = 'open'
  fakeSocket.watched = []
  vi.mocked(readOpcUaNodes).mockClear()
  vi.mocked(browseOpcUa).mockReset()
  vi.mocked(browseOpcUa).mockImplementation((_projectId, _id, options = {}) => {
    if (options.search) {
      const needle = options.search.toLowerCase()
      const candidates = [
        variable('Temperature', { path: ['Temperature'] }),
        variable('Running', { dataType: 'Boolean', path: ['Running'] }),
        variable('Load.Tag42', { path: ['Load', 'Load.Tag42'] }),
      ]
      const matched = candidates.filter(
        (node) => node.displayName.toLowerCase().includes(needle) || node.nodeId.toLowerCase().includes(needle),
      )
      return Promise.resolve({
        datasourceId: 'ds-1',
        nodeId: 'ns=0;i=85',
        parentNodeId: 'ns=0;i=85',
        recursive: true,
        truncated: false,
        nodes: matched,
        total: matched.length,
        offset: 0,
        nextCursor: null,
      })
    }
    const parent = options.nodeId ?? 'ns=0;i=85'
    // Root: two variables and a flat folder with 50k children, served by page.
    const all =
      parent === loadFolder.nodeId
        ? null
        : [variable('Temperature'), variable('Running', { dataType: 'Boolean' }), loadFolder]
    const total = all ? all.length : LOAD_COUNT
    const offset = options.cursor ?? 0
    const end = Math.min(total, offset + (options.limit ?? 200))
    const nodes = all
      ? all.slice(offset, end)
      : Array.from({ length: end - offset }, (_, index) => variable(`Load.Tag${offset + index + 1}`))
    return Promise.resolve({
      datasourceId: 'ds-1',
      nodeId: parent,
      parentNodeId: parent,
      recursive: false,
      truncated: false,
      nodes,
      total,
      offset,
      nextCursor: end < total ? end : null,
    })
  })
  vi.mocked(readOpcUaNodes).mockImplementation((_projectId, _id, nodeIds) =>
    Promise.resolve({
      datasourceId: 'ds-1',
      readAt: '2026-10-03T00:00:00.000Z',
      values: nodeIds.map((nodeId) => ({
        nodeId,
        value: nodeId.endsWith('Temperature') ? 21.5 : null,
        quality: nodeId.endsWith('Running') ? 'BadNodeIdUnknown' : 'Good',
        timestamp: '2026-10-03T00:00:00.000Z',
      })),
    }),
  )
})

describe('OpcUaBrowserDialog (read-only)', () => {
  it('reads a value only for the selected variable, without a create-tag form', async () => {
    renderWithProviders(
      <OpcUaBrowserDialog datasource={datasource} projectId="p1" canCreateTag={false} onClose={() => {}} />,
    )
    const tree = await screen.findByRole('tree')
    await within(tree).findByText('Temperature')
    // The Objects folder is selected: no details, nothing is read.
    expect(screen.queryByText('Giá trị hiện tại')).not.toBeInTheDocument()
    expect(within(tree).queryByText('21.5')).not.toBeInTheDocument()
    expect(fakeSocket.watched.flat()).toEqual([])

    fireEvent.click(within(tree).getByText('Temperature'))
    expect(await screen.findByText('Giá trị hiện tại')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('Giá trị')).toHaveTextContent('21.5'))
    expect(screen.getByText('Good')).toBeInTheDocument()
    expect(screen.getByText('DOUBLE')).toBeInTheDocument()
    // Pushed over the node value socket; nothing is polled over HTTP.
    expect(fakeSocket.watched.at(-1)).toEqual(['ns=2;s=Temperature'])
    expect(readOpcUaNodes).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Tạo tag' })).not.toBeInTheDocument()

    fireEvent.click(within(tree).getByText('Load'))
    expect(screen.queryByText('Giá trị hiện tại')).not.toBeInTheDocument()
  })

  it('polls over HTTP while the socket is unavailable', async () => {
    fakeSocket.status = 'unavailable'
    renderWithProviders(
      <OpcUaBrowserDialog datasource={datasource} projectId="p1" canCreateTag={false} onClose={() => {}} />,
    )
    const tree = await screen.findByRole('tree')
    fireEvent.click(await within(tree).findByText('Temperature'))
    await waitFor(() =>
      expect(readOpcUaNodes).toHaveBeenCalledWith('p1', 'ds-1', ['ns=2;s=Temperature'], expect.anything()),
    )
    await waitFor(() => expect(screen.getByLabelText('Giá trị')).toHaveTextContent('21.5'))
  })

  it('creates a tag from its row and keeps the details pane read-only', async () => {
    renderWithProviders(<OpcUaBrowserDialog datasource={datasource} projectId="p1" canCreateTag onClose={() => {}} />)
    const tree = await screen.findByRole('tree')
    const row = (await within(tree).findByText('Temperature')).closest('[role="treeitem"]') as HTMLElement
    const add = await within(row).findByRole('button', { name: 'Tạo tag' })
    fireEvent.click(add)
    const form = await screen.findByRole('dialog', { name: 'Tạo tag' })
    expect(within(form).getByLabelText('Tên tag')).toHaveValue('Temperature')
    fireEvent.click(within(form).getByRole('button', { name: 'Tạo tag' }))
    await waitFor(() =>
      expect(createTag).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: 'p1',
          datasourceId: 'ds-1',
          externalId: 'ns=2;s=Temperature',
          name: 'Temperature',
        }),
      ),
    )
    await waitFor(() => expect(within(row).queryByRole('button', { name: 'Tạo tag' })).not.toBeInTheDocument())
  })

  it('hides the add button on nodes already linked to this connection', async () => {
    vi.mocked(listProjectTags).mockResolvedValue([{ datasourceId: 'ds-1', externalId: 'ns=2;s=Temperature' }] as never)
    renderWithProviders(<OpcUaBrowserDialog datasource={datasource} projectId="p1" canCreateTag onClose={() => {}} />)
    const tree = await screen.findByRole('tree')
    await waitFor(() => expect(within(tree).getByLabelText('Đã có tag')).toBeInTheDocument())
    const row = within(tree).getByText('Temperature').closest('[role="treeitem"]') as HTMLElement
    expect(within(row).queryByRole('button', { name: 'Tạo tag' })).not.toBeInTheDocument()
    const other = within(tree).getByText('Running').closest('[role="treeitem"]') as HTMLElement
    expect(within(other).getByRole('button', { name: 'Tạo tag' })).toBeInTheDocument()
  })

  it('pages a 50k-node folder with infinite scroll and mounts only the visible rows', async () => {
    renderWithProviders(
      <OpcUaBrowserDialog datasource={datasource} projectId="p1" canCreateTag={false} onClose={() => {}} />,
    )
    const tree = await screen.findByRole('tree')
    fireEvent.click(await within(tree).findByRole('button', { name: 'Mở rộng Load' }))
    await within(tree).findByText('Load.Tag1')
    expect(within(tree).getByText((50_000).toLocaleString())).toBeInTheDocument()
    expect(within(tree).getAllByRole('treeitem').length).toBeLessThan(60)
    expect(browseOpcUa).toHaveBeenLastCalledWith(
      'p1',
      'ds-1',
      expect.objectContaining({ nodeId: 'ns=2;s=Load', cursor: 0, limit: 200 }),
      expect.anything(),
    )

    // Scrolling to the end of the loaded rows requests the next page.
    fireEvent.scroll(tree, { target: { scrollTop: 34 * 200 } })
    await waitFor(() =>
      expect(browseOpcUa).toHaveBeenCalledWith(
        'p1',
        'ds-1',
        expect.objectContaining({ nodeId: 'ns=2;s=Load', cursor: 200 }),
        expect.anything(),
      ),
    )
    // Row 213 exists only once the second page has arrived.
    await within(tree).findByText('Load.Tag210')
    expect(within(tree).getAllByRole('treeitem').length).toBeLessThan(60)
  })

  it('searches across OPC UA nodes and lets the user inspect or clear back to the tree', async () => {
    renderWithProviders(<OpcUaBrowserDialog datasource={datasource} projectId="p1" canCreateTag onClose={() => {}} />)
    await screen.findByRole('tree')

    const input = screen.getByPlaceholderText('Tìm biến theo tên hoặc NodeId...')
    fireEvent.change(input, { target: { value: 'Tag42' } })

    const results = await screen.findByRole('listbox', { name: 'Kết quả tìm kiếm OPC UA' })
    expect(await within(results).findByText('Load.Tag42')).toBeInTheDocument()
    expect(within(results).getByText(/Load · ns=2;s=Load\.Tag42/)).toBeInTheDocument()
    expect(browseOpcUa).toHaveBeenCalledWith(
      'p1',
      'ds-1',
      expect.objectContaining({ search: 'Tag42', limit: 200 }),
      expect.anything(),
    )

    fireEvent.click(within(results).getByText('Load.Tag42'))
    expect(await screen.findByText('Giá trị hiện tại')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Xóa tìm kiếm' }))
    expect(await screen.findByRole('tree')).toBeInTheDocument()
  })
})
