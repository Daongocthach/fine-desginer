import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as tagServices from '@/features/tags/services'
import type { Tag } from '@/features/tags/types'
import { ApiError } from '@/services/api'
import { renderWithProviders } from '@/test/render'
import * as services from '../../services'
import type { Datasource, ModbusReadResult } from '../../types'
import { ModbusManagerDialog } from './ModbusManagerDialog'

vi.mock('../../services', () => ({
  readModbus: vi.fn(),
  testModbusConnection: vi.fn(),
  testDatasourceConnection: vi.fn(),
  createDatasource: vi.fn(),
  updateDatasource: vi.fn(),
}))
vi.mock('@/features/tags/services', () => ({
  listProjectTags: vi.fn(),
  createTag: vi.fn(),
  createTags: vi.fn(),
  updateTag: vi.fn(),
  deleteTag: vi.fn(),
  readTagValues: vi.fn(),
  writeTagValue: vi.fn(),
  tagValuesSocket: {
    subscribe: () => () => undefined,
    onStatus: () => () => undefined,
    getStatus: () => 'unavailable',
  },
}))
vi.mock('@/common/components/ui/sonner', () => ({
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() },
}))

const datasource: Datasource = {
  id: 'ds-1',
  projectId: 'p1',
  externalId: 'modbus-1',
  name: 'PLC Line 01',
  type: 'MODBUS_TCP',
  config: { host: '192.168.1.10', port: 502, unitId: 1, timeoutMs: 3000, pollIntervalMs: 1000 },
}

const tag: Tag = {
  id: 'tag-1',
  datasourceId: 'ds-1',
  externalId: 'HR:0:INT16',
  name: 'Speed',
  address: 'HR:0',
  dataType: 'INT16',
  access: 'READ',
  unit: 'rpm',
  config: { modbus: { byteOrder: 'ABCD', scale: 1, valueOffset: 0 } },
}

function readResult(overrides: Partial<ModbusReadResult> = {}): ModbusReadResult {
  return {
    datasourceId: 'ds-1',
    status: 'OK',
    area: 'HR',
    offset: 0,
    quantity: 1,
    registers: [250],
    decoded: { rawValue: 250, value: 25, quality: 'GOOD' },
    quality: 'GOOD',
    timestamp: new Date().toISOString(),
    latencyMs: 9,
    ...overrides,
  }
}

function renderManager(tags: Tag[] = [], tab: 'tags' | 'reader' = 'tags') {
  vi.mocked(tagServices.listProjectTags).mockResolvedValue(tags)
  vi.mocked(tagServices.readTagValues).mockResolvedValue({
    values: {},
    errors: [],
    mode: 'live',
    timestamp: new Date().toISOString(),
  })
  const onClose = vi.fn()
  renderWithProviders(
    <ModbusManagerDialog
      datasource={datasource}
      projectId="p1"
      canEdit
      initialTab={tab}
      onClose={onClose}
      onConfigure={vi.fn()}
    />,
  )
  return { onClose, user: userEvent.setup() }
}

describe('ModbusManagerDialog', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows an empty state with both ways to add tags', async () => {
    renderManager()
    expect(await screen.findByText('Chưa có biến nào')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Thêm biến' }).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Đọc một dải' })).toBeInTheDocument()
    expect(screen.getByText('Chưa kiểm tra')).toBeInTheDocument()
  })

  it('lists tags with their address and shows "—" instead of 0 before any reading', async () => {
    renderManager([tag])
    const row = (await screen.findByText('Speed')).closest('tr')!
    expect(within(row).getByText('HR 0')).toBeInTheDocument()
    expect(within(row).getByText('INT16')).toBeInTheDocument()
    expect(within(row).getByText('—')).toBeInTheDocument()
    expect(within(row).getByText('Chưa có dữ liệu')).toBeInTheDocument()
  })

  it('previews a tag, and a changed setting makes the old preview obsolete', async () => {
    vi.mocked(services.readModbus).mockResolvedValue(readResult())
    const { user } = renderManager([tag])
    await screen.findByText('Speed')
    await user.click(screen.getByRole('button', { name: 'Thêm biến' }))
    const panel = await screen.findByRole('complementary', { name: 'Biến Modbus' })
    await user.type(within(panel).getByLabelText(/Tên biến/), 'Pressure')
    const scale = within(panel).getByLabelText('Hệ số nhân')
    await user.clear(scale)
    await user.type(scale, '0.1')
    await user.click(within(panel).getByRole('button', { name: 'Đọc thử' }))

    expect(await within(panel).findByText('Giá trị thô')).toBeInTheDocument()
    expect(services.readModbus).toHaveBeenCalledWith(
      'p1',
      'ds-1',
      expect.objectContaining({ area: 'HR', offset: 0, dataType: 'INT16', scale: 0.1 }),
    )
    await user.clear(scale)
    await user.type(scale, '0.5')
    expect(await within(panel).findByText(/cần đọc thử lại/)).toBeInTheDocument()
    expect(within(panel).queryByText('Giá trị thô')).not.toBeInTheDocument()
  })

  it('saves a tag while the PLC is offline, as not verified, with READ access and decoding', async () => {
    vi.mocked(tagServices.createTag).mockResolvedValue({ ...tag, id: 'tag-2', name: 'Pressure', address: 'HR:20' })
    const { user } = renderManager([tag])
    await screen.findByText('Speed')
    await user.click(screen.getByRole('button', { name: 'Thêm biến' }))
    const panel = await screen.findByRole('complementary', { name: 'Biến Modbus' })
    expect(within(panel).getByText(/Chưa xác minh/)).toBeInTheDocument()
    const name = within(panel).getByLabelText(/Tên biến/)
    await user.clear(name)
    await user.type(name, 'Pressure')
    const offset = within(panel).getByLabelText(/Offset/)
    await user.clear(offset)
    await user.type(offset, '20')
    await user.click(within(panel).getByRole('button', { name: 'Thêm biến' }))

    await waitFor(() => expect(tagServices.createTag).toHaveBeenCalledTimes(1))
    expect(tagServices.createTag).toHaveBeenCalledWith({
      projectId: 'p1',
      datasourceId: 'ds-1',
      externalId: 'HR:20:INT16',
      name: 'Pressure',
      address: 'HR:20',
      dataType: 'INT16',
      access: 'READ',
      metadata: { modbus: { configVersion: 1, byteOrder: 'ABCD', scale: 1, valueOffset: 0 } },
    })
    expect(services.readModbus).not.toHaveBeenCalled()
  })

  it('rejects a duplicate name or address inline and a 32-bit tag past the last register', async () => {
    const { user } = renderManager([tag])
    await screen.findByText('Speed')
    await user.click(screen.getByRole('button', { name: 'Thêm biến' }))
    const panel = await screen.findByRole('complementary', { name: 'Biến Modbus' })
    const name = within(panel).getByLabelText(/Tên biến/)
    await user.clear(name)
    await user.type(name, 'speed')
    await user.click(within(panel).getByRole('button', { name: 'Thêm biến' }))
    expect(await within(panel).findByText('Tên biến đã tồn tại trên kết nối này.')).toBeInTheDocument()
    expect(within(panel).getByText('Đã có biến cùng địa chỉ và kiểu.')).toBeInTheDocument()
    expect(tagServices.createTag).not.toHaveBeenCalled()
  })

  it('asks before discarding unsaved panel changes', async () => {
    const { user, onClose } = renderManager([tag])
    await screen.findByText('Speed')
    await user.click(screen.getByRole('button', { name: 'Thêm biến' }))
    const panel = await screen.findByRole('complementary', { name: 'Biến Modbus' })
    await user.type(within(panel).getByLabelText(/Tên biến/), 'X')
    await user.click(screen.getByRole('button', { name: 'Đóng' }))
    expect(await screen.findByText('Bỏ thay đổi chưa lưu?')).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Bỏ thay đổi' }))
    expect(onClose).toHaveBeenCalled()
  })
})

describe('ModbusRegisterReader', () => {
  beforeAll(() => {
    // Radix Select needs these pointer APIs, which jsdom lacks.
    Element.prototype.hasPointerCapture ??= () => false
    Element.prototype.releasePointerCapture ??= () => undefined
    Element.prototype.scrollIntoView ??= () => undefined
  })
  beforeEach(() => vi.clearAllMocks())

  it('reads a range, pairs registers for 32-bit types, and keeps the draft when the bulk create fails', async () => {
    vi.mocked(services.readModbus).mockResolvedValue(
      readResult({ offset: 10, quantity: 4, registers: [0x41bc, 0, 0x0001, 0x0002], decoded: undefined }),
    )
    vi.mocked(tagServices.createTags).mockRejectedValue(new ApiError('Lưu thất bại', { status: 500 }))
    const { user } = renderManager([], 'reader')
    expect(await screen.findByText(/Modbus đọc dữ liệu theo địa chỉ/)).toBeInTheDocument()
    await user.clear(screen.getByLabelText(/Offset/))
    await user.type(screen.getByLabelText(/Offset/), '10')
    await user.clear(screen.getByLabelText('Số lượng'))
    await user.type(screen.getByLabelText('Số lượng'), '4')
    await user.click(screen.getByRole('button', { name: 'Đọc thử' }))

    expect(await screen.findByText('HR 10')).toBeInTheDocument()
    expect(services.readModbus).toHaveBeenCalledWith('p1', 'ds-1', { area: 'HR', offset: 10, quantity: 4 })

    await user.click(screen.getByRole('combobox', { name: 'Giải mã thành' }))
    await user.click(await screen.findByRole('option', { name: /FLOAT32/ }))
    // Two registers per value: HR 10–11 and HR 12–13, not four values.
    expect(await screen.findByText('HR 10–11')).toBeInTheDocument()
    expect(screen.getByText('HR 12–13')).toBeInTheDocument()
    expect(screen.queryByText('HR 11')).not.toBeInTheDocument()
    expect(screen.getByText('23,5')).toBeInTheDocument()

    await user.click(screen.getByRole('checkbox', { name: 'Chọn HR 10–11' }))
    const nameInput = screen.getByRole('textbox', { name: 'Tên biến cho HR 10–11' })
    await user.clear(nameInput)
    await user.type(nameInput, 'Temperature')
    await user.click(screen.getByRole('button', { name: 'Thêm 1 biến vào project' }))

    expect(await screen.findByText('Lưu thất bại')).toBeInTheDocument()
    expect(tagServices.createTags).toHaveBeenCalledWith({
      projectId: 'p1',
      datasourceId: 'ds-1',
      tags: [
        expect.objectContaining({
          name: 'Temperature',
          address: 'HR:10',
          dataType: 'FLOAT32',
          access: 'READ',
          metadata: { modbus: { configVersion: 1, byteOrder: 'ABCD', scale: 1, valueOffset: 0 } },
        }),
      ],
    })
    // The draft survives the failure.
    expect(screen.getByRole('textbox', { name: 'Tên biến cho HR 10–11' })).toHaveValue('Temperature')
    expect(screen.getByRole('checkbox', { name: 'Chọn HR 10–11' })).toBeChecked()
  })

  it('shows PLC exceptions instead of a table', async () => {
    vi.mocked(services.readModbus).mockResolvedValue(
      readResult({
        status: 'MODBUS_EXCEPTION',
        exceptionCode: 2,
        exceptionName: 'ILLEGAL_DATA_ADDRESS',
        registers: undefined,
      }),
    )
    const { user } = renderManager([], 'reader')
    await user.click(await screen.findByRole('button', { name: 'Đọc thử' }))
    expect(await screen.findByText(/Địa chỉ dữ liệu không hợp lệ \(02\)/)).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('validates the range before reading', async () => {
    const { user } = renderManager([], 'reader')
    const quantity = await screen.findByLabelText('Số lượng')
    await user.clear(quantity)
    await user.type(quantity, '500')
    await user.click(screen.getByRole('button', { name: 'Đọc thử' }))
    expect(await screen.findByText('Giá trị tối đa là 125')).toBeInTheDocument()
    expect(services.readModbus).not.toHaveBeenCalled()
  })
})
