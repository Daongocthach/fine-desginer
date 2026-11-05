import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as datasourceServices from '@/features/datasources/services'
import type { Datasource } from '@/features/datasources/types'
import * as projectServices from '@/features/projects/services'
import * as tagServices from '@/features/tags/services'
import { renderWithProviders } from '@/test/render'
import { DesignerProvider } from '../../stores/designer.store'
import { ProjectCommunicationTab } from './ProjectCommunicationTab'

vi.mock('@/features/datasources/services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/datasources/services')>()),
  listProjectDatasources: vi.fn(),
  testDatasourceConnection: vi.fn(),
  testModbusConnection: vi.fn(),
  browseOpcUa: vi.fn(),
  readOpcUaNodes: vi.fn(),
}))
vi.mock('@/features/projects/services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/projects/services')>()),
  getProject: vi.fn(),
}))
vi.mock('@/features/tags/services', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/tags/services')>()),
  listProjectTags: vi.fn(),
  readTagValues: vi.fn(),
}))

const datasources: Datasource[] = [
  {
    id: 'modbus-1',
    projectId: 'p1',
    externalId: 'm',
    name: 'PLC Mitsubishi - Line 01',
    type: 'MODBUS_TCP',
    config: { configVersion: 1, host: '192.168.1.10', port: 502, unitId: 1, timeoutMs: 3000, pollIntervalMs: 1000 },
    _count: { tags: 3 },
  },
  {
    id: 'legacy-1',
    projectId: 'p1',
    externalId: 'l',
    name: 'Old Modbus',
    type: 'MODBUS_TCP',
    config: { endpoint: 'tcp://192.168.1.11:1502' },
    _count: { tags: 0 },
  },
  {
    id: 'opc-1',
    projectId: 'p1',
    externalId: 'o',
    name: 'OPC Simulator',
    type: 'OPC_UA',
    config: { endpoint: 'opc.tcp://localhost:4840' },
    _count: { tags: 1 },
  },
  {
    id: 'tcp-1',
    projectId: 'p1',
    externalId: 't',
    name: 'Raw socket',
    type: 'TCP_IP',
    config: { endpoint: 'tcp://10.0.0.5:9000' },
    _count: { tags: 0 },
  },
]

function renderTab() {
  return renderWithProviders(
    <DesignerProvider initial={{ screen: { id: 's1', name: 'Main', width: 800, height: 600 } }}>
      <ProjectCommunicationTab projectId="p1" />
    </DesignerProvider>,
  )
}

describe('ProjectCommunicationTab with Modbus TCP', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(datasourceServices.listProjectDatasources).mockResolvedValue(datasources)
    vi.mocked(datasourceServices.testDatasourceConnection).mockResolvedValue({
      connected: true,
      supported: true,
      message: '',
    })
    vi.mocked(projectServices.getProject).mockResolvedValue({ id: 'p1', accessPermission: 'EDIT' } as never)
    vi.mocked(tagServices.listProjectTags).mockResolvedValue([])
    vi.mocked(tagServices.readTagValues).mockResolvedValue({ values: {}, errors: [], mode: 'live', timestamp: '' })
  })

  it('lists a Modbus connection once, under Modbus, with endpoint and tag count but no pill while untested', async () => {
    renderTab()
    await screen.findByText('PLC Mitsubishi - Line 01')
    const modbusGroup = (await screen.findByRole('button', { name: 'Modbus' })).parentElement!
      .parentElement as HTMLElement
    expect(within(modbusGroup).getByText('PLC Mitsubishi - Line 01')).toBeInTheDocument()
    expect(within(modbusGroup).getByText('192.168.1.10:502')).toBeInTheDocument()
    // A legacy tcp:// endpoint is read as IP and port.
    expect(within(modbusGroup).getByText('192.168.1.11:1502')).toBeInTheDocument()
    // An untested connection has no status yet, so no pill is shown (as for an unknown status).
    expect(within(modbusGroup).queryByText('Chưa kiểm tra')).not.toBeInTheDocument()
    expect(within(modbusGroup).getByText('3 biến trong dự án')).toBeInTheDocument()

    // MODBUS_TCP must not be matched by the TCP/IP group.
    expect(screen.getAllByText('PLC Mitsubishi - Line 01')).toHaveLength(1)
    const tcpGroup = screen.getByRole('button', { name: 'TCP/IP' }).parentElement!.parentElement as HTMLElement
    expect(within(tcpGroup).getByText('Raw socket')).toBeInTheDocument()
    expect(within(tcpGroup).queryByText('Old Modbus')).not.toBeInTheDocument()
  })

  it('never polls Modbus connections for their status, only the others', async () => {
    renderTab()
    await screen.findByText('OPC Simulator')
    await waitFor(() => expect(datasourceServices.testDatasourceConnection).toHaveBeenCalled())
    const ids = vi.mocked(datasourceServices.testDatasourceConnection).mock.calls.map((call) => call[1])
    expect(ids.sort()).toEqual(['opc-1', 'tcp-1'])
    expect(datasourceServices.testModbusConnection).not.toHaveBeenCalled()
  })

  it('opens the Modbus manager (not the OPC UA browser) when a Modbus connection is clicked', async () => {
    const user = userEvent.setup()
    renderTab()
    await user.click(await screen.findByText('PLC Mitsubishi - Line 01'))
    expect(await screen.findByRole('dialog')).toHaveTextContent('192.168.1.10:502 · Unit 1')
    expect(datasourceServices.browseOpcUa).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('tests only when asked and then shows the result with icon and text', async () => {
    vi.mocked(datasourceServices.testModbusConnection).mockResolvedValue({
      datasourceId: 'modbus-1',
      name: 'PLC Mitsubishi - Line 01',
      type: 'MODBUS_TCP',
      supported: true,
      connected: true,
      status: 'READ_OK',
      tagCount: 3,
      checkedAt: new Date().toISOString(),
      latencyMs: 11,
      message: '',
      modbus: { endpointKey: '192.168.1.10:502/1', tcp: { ok: true }, probe: null },
    })
    const user = userEvent.setup()
    renderTab()
    await screen.findByText('PLC Mitsubishi - Line 01')
    await user.click(screen.getByRole('button', { name: /Tùy chọn PLC Mitsubishi - Line 01/ }))
    await user.click(await screen.findByRole('menuitem', { name: 'Kiểm tra kết nối' }))
    expect(await screen.findByText('Đọc Modbus thành công')).toBeInTheDocument()
    expect(datasourceServices.testModbusConnection).toHaveBeenCalledWith('p1', 'modbus-1', {})
  })

  it('hides protocols without connections and offers the supported ones from the header "+"', async () => {
    const user = userEvent.setup()
    renderTab()
    await screen.findByText('PLC Mitsubishi - Line 01')
    expect(screen.queryByRole('button', { name: 'MQTT' })).not.toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Thêm kết nối' }))
    const items = await screen.findAllByRole('menuitem')
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining('OPC UA'),
      expect.stringContaining('Modbus'),
      expect.stringContaining('MQTT'),
    ])
    await user.click(items[2])
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
  })

  it('shows a green "connected" pill for polled connections and nothing when the status is unknown', async () => {
    vi.mocked(datasourceServices.testDatasourceConnection).mockImplementation(async (_projectId, id) =>
      id === 'opc-1'
        ? { connected: true, supported: true, message: '' }
        : { connected: false, supported: false, message: '' },
    )
    renderTab()
    const opcGroup = (await screen.findByRole('button', { name: 'OPC UA' })).parentElement!.parentElement as HTMLElement
    expect(await within(opcGroup).findByText('Đã kết nối')).toBeInTheDocument()
    expect(within(opcGroup).getByText('opc.tcp://localhost:4840')).toBeInTheDocument()
    const tcpGroup = screen.getByRole('button', { name: 'TCP/IP' }).parentElement!.parentElement as HTMLElement
    expect(within(tcpGroup).queryByText('Đã kết nối')).not.toBeInTheDocument()
    expect(within(tcpGroup).queryByText('Chưa xác định trạng thái')).not.toBeInTheDocument()
  })

  it('filters by client name, endpoint or protocol and collapses a group from its chevron', async () => {
    const user = userEvent.setup()
    renderTab()
    await screen.findByText('OPC Simulator')
    const search = screen.getByRole('textbox', { name: 'Tìm kiếm protocol, client' })

    await user.type(search, '10.0.0.5')
    expect(screen.getByText('Raw socket')).toBeInTheDocument()
    expect(screen.queryByText('OPC Simulator')).not.toBeInTheDocument()

    await user.clear(search)
    await user.type(search, 'opc ua')
    expect(screen.getByText('OPC Simulator')).toBeInTheDocument()
    expect(screen.queryByText('Raw socket')).not.toBeInTheDocument()

    await user.clear(search)
    await user.click(screen.getByRole('button', { name: 'Modbus' }))
    expect(screen.queryByText('PLC Mitsubishi - Line 01')).not.toBeInTheDocument()
    expect(screen.getByText('OPC Simulator')).toBeInTheDocument()
  })
})
