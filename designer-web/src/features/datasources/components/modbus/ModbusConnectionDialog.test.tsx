import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/api'
import { renderWithProviders } from '@/test/render'
import * as services from '../../services'
import type { Datasource, ModbusTestResult } from '../../types'
import { ModbusConnectionDialog } from './ModbusConnectionDialog'

vi.mock('../../services', () => ({
  createDatasource: vi.fn(),
  updateDatasource: vi.fn(),
  testModbusConnection: vi.fn(),
  testDatasourceConnection: vi.fn(),
  readModbus: vi.fn(),
}))

const existing: Datasource[] = [
  {
    id: 'ds-1',
    projectId: 'p1',
    externalId: 'modbus-1',
    name: 'Line 02',
    type: 'MODBUS_TCP',
    config: { host: '192.168.1.20', port: 502, unitId: 1 },
  },
]

const created: Datasource = {
  id: 'ds-2',
  projectId: 'p1',
  externalId: 'modbus-tcp-1',
  name: 'PLC Mitsubishi - Line 01',
  type: 'MODBUS_TCP',
  config: { host: '192.168.1.10', port: 502, unitId: 1, timeoutMs: 3000, pollIntervalMs: 1000 },
}

function testResult(overrides: Partial<ModbusTestResult>): ModbusTestResult {
  return {
    datasourceId: 'ds-2',
    name: created.name,
    type: 'MODBUS_TCP',
    supported: true,
    connected: true,
    status: 'TCP_OK',
    tagCount: 0,
    checkedAt: new Date().toISOString(),
    latencyMs: 8,
    message: '',
    modbus: { endpointKey: '192.168.1.10:502/1', tcp: { ok: true, latencyMs: 4 }, probe: null },
    ...overrides,
  }
}

function renderDialog(onClose = vi.fn()) {
  renderWithProviders(
    <ModbusConnectionDialog open projectId="p1" existing={existing} onClose={onClose} onManageTags={vi.fn()} />,
  )
  return { onClose, user: userEvent.setup() }
}

async function fill(user: ReturnType<typeof userEvent.setup>, name: string, host: string) {
  const nameInput = screen.getByLabelText(/Tên kết nối/)
  await user.clear(nameInput)
  await user.type(nameInput, name)
  await user.type(screen.getByLabelText(/Địa chỉ IP/), host)
}

describe('ModbusConnectionDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(services.createDatasource).mockResolvedValue(created)
  })

  it('has separate IP and port inputs, port 502 and advanced settings collapsed', () => {
    renderDialog()
    expect(screen.getByLabelText(/Địa chỉ IP/)).toHaveValue('')
    expect(screen.getByLabelText(/^Port/)).toHaveValue(502)
    expect(screen.getByRole('button', { name: 'Cài đặt nâng cao' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByLabelText(/Unit ID/)).not.toBeInTheDocument()
  })

  it('creates with host/port/unit fields, then offers an explicit test without calling it', async () => {
    const { user } = renderDialog()
    await fill(user, 'PLC Mitsubishi - Line 01', '192.168.1.10')
    await user.click(screen.getByRole('button', { name: 'Tạo kết nối' }))

    expect(await screen.findByText('Đã tạo kết nối')).toBeInTheDocument()
    expect(services.createDatasource).toHaveBeenCalledWith('p1', {
      name: 'PLC Mitsubishi - Line 01',
      externalId: expect.stringMatching(/^modbus-tcp-/),
      type: 'MODBUS_TCP',
      config: { configVersion: 1, host: '192.168.1.10', port: 502, unitId: 1, timeoutMs: 3000, pollIntervalMs: 1000 },
    })
    expect(screen.getByText('192.168.1.10:502 · Unit 1')).toBeInTheDocument()
    expect(screen.getByText('Chưa kiểm tra')).toBeInTheDocument()
    // Creating never tests.
    expect(services.testModbusConnection).not.toHaveBeenCalled()
    expect(services.testDatasourceConnection).not.toHaveBeenCalled()
  })

  it('keeps the connection when the test fails and does not create it again', async () => {
    vi.mocked(services.testModbusConnection).mockResolvedValue(
      testResult({
        connected: false,
        status: 'CONNECTION_REFUSED',
        errorCode: 'CONNECTION_REFUSED',
        modbus: { endpointKey: '192.168.1.10:502/1', tcp: { ok: false }, probe: null },
      }),
    )
    const { user } = renderDialog()
    await fill(user, 'PLC Mitsubishi - Line 01', '192.168.1.10')
    await user.click(screen.getByRole('button', { name: 'Tạo kết nối' }))
    await user.click(await screen.findByRole('button', { name: 'Kiểm tra kết nối' }))

    expect(await screen.findByText('Kết nối bị từ chối')).toBeInTheDocument()
    expect(screen.getByText(/PLC từ chối kết nối tại port 502/)).toBeInTheDocument()
    expect(services.createDatasource).toHaveBeenCalledTimes(1)
  })

  it('does not call an open TCP socket a successful Modbus read', async () => {
    vi.mocked(services.testModbusConnection).mockResolvedValue(testResult({ status: 'TCP_OK' }))
    const { user } = renderDialog()
    await fill(user, 'PLC Mitsubishi - Line 01', '192.168.1.10')
    await user.click(screen.getByRole('button', { name: 'Tạo kết nối' }))
    await user.click(await screen.findByRole('button', { name: 'Kiểm tra kết nối' }))

    expect(await screen.findByText('Đã kết nối TCP, chưa xác nhận đọc thanh ghi')).toBeInTheDocument()
    expect(screen.queryByText('Đọc Modbus thành công')).not.toBeInTheDocument()
  })

  it('validates IPv4 inline and focuses the first invalid field without submitting', async () => {
    const { user } = renderDialog()
    await user.type(screen.getByLabelText(/Địa chỉ IP/), '192.168.1.999')
    await user.click(screen.getByRole('button', { name: 'Tạo kết nối' }))

    expect(await screen.findByText(/Nhập địa chỉ IPv4 hợp lệ/)).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText(/Địa chỉ IP/)).toHaveFocus())
    expect(services.createDatasource).not.toHaveBeenCalled()
  })

  it('opens the advanced section for an invalid Unit ID', async () => {
    const { user } = renderDialog()
    await fill(user, 'PLC', '192.168.1.10')
    await user.click(screen.getByRole('button', { name: 'Cài đặt nâng cao' }))
    const unit = screen.getByLabelText(/Unit ID/)
    await user.clear(unit)
    await user.type(unit, '300')
    await user.click(screen.getByRole('button', { name: 'Tạo kết nối' }))
    expect(await screen.findByText('Giá trị tối đa là 255')).toBeInTheDocument()
    expect(services.createDatasource).not.toHaveBeenCalled()
  })

  it('rejects a duplicate name and a duplicate PLC endpoint', async () => {
    const { user } = renderDialog()
    await fill(user, 'line 02', '192.168.1.20')
    await user.click(screen.getByRole('button', { name: 'Tạo kết nối' }))
    expect(await screen.findByText('Tên kết nối đã tồn tại.')).toBeInTheDocument()
    expect(await screen.findByText(/Đã có kết nối tới thiết bị này/)).toBeInTheDocument()
    expect(services.createDatasource).not.toHaveBeenCalled()
  })

  it('keeps the entered values and shows the server error when saving fails', async () => {
    vi.mocked(services.createDatasource).mockRejectedValue(new ApiError('boom', { status: 500 }))
    const { user, onClose } = renderDialog()
    await fill(user, 'PLC Mitsubishi - Line 01', '192.168.1.10')
    await user.click(screen.getByRole('button', { name: 'Tạo kết nối' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('boom')
    expect(screen.getByLabelText(/Địa chỉ IP/)).toHaveValue('192.168.1.10')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('submits once when Enter is pressed twice quickly', async () => {
    const { promise, resolve } = (() => {
      let resolveFn!: (value: Datasource) => void
      const p = new Promise<Datasource>((r) => (resolveFn = r))
      return { promise: p, resolve: resolveFn }
    })()
    vi.mocked(services.createDatasource).mockReturnValue(promise)
    const { user } = renderDialog()
    await fill(user, 'PLC Mitsubishi - Line 01', '192.168.1.10')
    await user.keyboard('{Enter}{Enter}')
    await waitFor(() => expect(services.createDatasource).toHaveBeenCalledTimes(1))
    resolve(created)
    expect(await screen.findByText('Đã tạo kết nối')).toBeInTheDocument()
    expect(services.createDatasource).toHaveBeenCalledTimes(1)
  })

  it('edits a Modbus RTU connection on a serial port', async () => {
    const rtu: Datasource = {
      id: 'ds-3',
      projectId: 'p1',
      externalId: 'modbus-rtu-1',
      name: 'Energy meters',
      type: 'MODBUS_RTU',
      config: { transport: 'RTU', path: '/dev/ttyUSB0', baudRate: 19200, parity: 'even', unitId: 5 },
    }
    vi.mocked(services.updateDatasource).mockResolvedValue(rtu)
    const onClose = vi.fn()
    renderWithProviders(
      <ModbusConnectionDialog open projectId="p1" datasource={rtu} existing={[...existing, rtu]} onClose={onClose} />,
    )
    const user = userEvent.setup()
    expect(screen.queryByLabelText(/Địa chỉ IP/)).not.toBeInTheDocument()
    const path = screen.getByLabelText(/Cổng serial/)
    expect(path).toHaveValue('/dev/ttyUSB0')
    await user.clear(path)
    await user.type(path, '/dev/ttyUSB1')
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(services.updateDatasource).toHaveBeenCalledWith('p1', 'ds-3', {
      name: 'Energy meters',
      type: 'MODBUS_RTU',
      config: {
        configVersion: 1,
        transport: 'RTU',
        path: '/dev/ttyUSB1',
        baudRate: 19200,
        dataBits: 8,
        parity: 'even',
        stopBits: 1,
        unitId: 5,
        timeoutMs: 3000,
        pollIntervalMs: 1000,
        host: null,
        port: null,
      },
    })
  })

  it('rejects a serial path that is not a serial port', async () => {
    const rtu: Datasource = {
      id: 'ds-3',
      projectId: 'p1',
      externalId: 'modbus-rtu-1',
      name: 'Energy meters',
      type: 'MODBUS_RTU',
      config: { transport: 'RTU', path: '/dev/ttyUSB0', unitId: 5 },
    }
    renderWithProviders(
      <ModbusConnectionDialog open projectId="p1" datasource={rtu} existing={[rtu]} onClose={vi.fn()} />,
    )
    const user = userEvent.setup()
    const path = screen.getByLabelText(/Cổng serial/)
    await user.clear(path)
    await user.type(path, '/etc/passwd')
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
    expect(await screen.findByText(/Nhập cổng serial hợp lệ/)).toBeInTheDocument()
    expect(services.updateDatasource).not.toHaveBeenCalled()
  })
})
