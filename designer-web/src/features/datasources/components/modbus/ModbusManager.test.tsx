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

beforeAll(() => {
  // Radix Select needs these pointer APIs, which jsdom lacks.
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

describe('ModbusManagerDialog', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows an empty state with both ways to add tags', async () => {
    renderManager()
    expect(await screen.findByText('Chưa có biến nào')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Thêm biến' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Đọc một dải từ PLC/ })).toBeInTheDocument()
    expect(screen.getByText('Chưa kiểm tra')).toBeInTheDocument()
  })

  it('lists tags with address and type, and shows "—" instead of 0 before any reading', async () => {
    renderManager([tag])
    const row = (await screen.findByText('Speed')).closest('tr')!
    expect(within(row).getByText('HR')).toBeInTheDocument()
    expect(within(row).getByText('0')).toBeInTheDocument()
    expect(within(row).getByText('INT16')).toBeInTheDocument()
    expect(within(row).getAllByText('—').length).toBeGreaterThan(0)
    expect(within(row).getByText('Chưa có dữ liệu')).toBeInTheDocument()
  })

  it('filters the list by memory area', async () => {
    const coil: Tag = { ...tag, id: 'tag-2', name: 'Pump', address: 'CO:3', dataType: 'BOOL', externalId: 'CO:3:BOOL' }
    const { user } = renderManager([tag, coil])
    await screen.findByText('Speed')
    await user.click(screen.getByRole('radio', { name: /^CO/ }))
    expect(screen.getByText('Pump')).toBeInTheDocument()
    expect(screen.queryByText('Speed')).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: /Tất cả/ }))
    expect(screen.getByText('Speed')).toBeInTheDocument()
  })

  it('switches between the tag list and the register reader with tabs', async () => {
    const { user } = renderManager([tag])
    await screen.findByText('Speed')
    await user.click(screen.getByRole('tab', { name: /Đọc từ PLC/ }))
    expect(await screen.findByText(/Modbus đọc dữ liệu theo địa chỉ/)).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /Danh sách biến/ }))
    expect(await screen.findByText('Speed')).toBeInTheDocument()
  })

  it('adds a tag from the side panel', async () => {
    vi.mocked(tagServices.createTag).mockResolvedValue({ ...tag, id: 'tag-2', name: 'Pressure', address: 'HR:1' })
    const { user } = renderManager([tag])
    await screen.findByText('Speed')
    await user.click(screen.getByRole('button', { name: 'Thêm biến' }))

    const form = screen.getByRole('form', { name: 'Thêm biến' })
    const nameInput = within(form).getByLabelText(/Tên biến/)
    await user.clear(nameInput)
    await user.type(nameInput, 'Pressure')
    const offsetInput = within(form).getByLabelText(/Offset/)
    await user.clear(offsetInput)
    await user.type(offsetInput, '1')
    await user.click(within(form).getByRole('button', { name: 'Thêm biến' }))

    await waitFor(() => expect(tagServices.createTag).toHaveBeenCalledTimes(1))
    expect(tagServices.createTag).toHaveBeenCalledWith({
      projectId: 'p1',
      datasourceId: 'ds-1',
      externalId: 'HR:1:INT16',
      name: 'Pressure',
      address: 'HR:1',
      dataType: 'INT16',
      access: 'READ',
      metadata: { modbus: { configVersion: 1, byteOrder: 'ABCD', scale: 1, valueOffset: 0 } },
    })
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Thêm biến' })).not.toBeInTheDocument())
  })

  it('rejects a duplicate name in the side panel', async () => {
    const { user } = renderManager([tag])
    await screen.findByText('Speed')
    await user.click(screen.getByRole('button', { name: 'Thêm biến' }))
    const form = screen.getByRole('form', { name: 'Thêm biến' })
    const nameInput = within(form).getByLabelText(/Tên biến/)
    await user.clear(nameInput)
    await user.type(nameInput, 'Speed')
    await user.click(within(form).getByRole('button', { name: 'Thêm biến' }))

    expect(await within(form).findByText('Tên biến đã tồn tại trên kết nối này.')).toBeInTheDocument()
    expect(tagServices.createTag).not.toHaveBeenCalled()
  })

  it('closes the side panel when cancelled', async () => {
    const { user } = renderManager([tag])
    await screen.findByText('Speed')
    await user.click(screen.getByRole('button', { name: 'Thêm biến' }))
    const form = screen.getByRole('form', { name: 'Thêm biến' })
    await user.click(within(form).getByRole('button', { name: 'Hủy' }))
    expect(screen.queryByRole('form', { name: 'Thêm biến' })).not.toBeInTheDocument()
  })

  it('edits an existing tag from its row and keeps the type and unit', async () => {
    vi.mocked(tagServices.updateTag).mockResolvedValue({ ...tag, name: 'Speed 2' })
    const { user } = renderManager([tag])
    const row = (await screen.findByText('Speed')).closest('tr')!
    await user.click(within(row).getByRole('button', { name: 'Sửa biến Speed' }))

    const form = screen.getByRole('form', { name: 'Sửa biến' })
    // The panel opens beside the list instead of another popup.
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    const nameInput = within(form).getByLabelText(/Tên biến/)
    expect(nameInput).toHaveValue('Speed')
    await user.clear(nameInput)
    await user.type(nameInput, 'Speed 2')
    await user.click(within(form).getByRole('button', { name: 'Lưu thay đổi' }))

    await waitFor(() => expect(tagServices.updateTag).toHaveBeenCalledTimes(1))
    expect(vi.mocked(tagServices.updateTag).mock.calls[0][0]).toBe('tag-1')
    expect(vi.mocked(tagServices.updateTag).mock.calls[0][1]).toMatchObject({
      name: 'Speed 2',
      address: 'HR:0',
      dataType: 'INT16',
      unit: 'rpm',
    })
  })

  it('asks before discarding unsaved changes in the side panel', async () => {
    const { user } = renderManager([tag])
    const row = (await screen.findByText('Speed')).closest('tr')!
    await user.click(within(row).getByRole('button', { name: 'Sửa biến Speed' }))
    await user.type(within(screen.getByRole('form', { name: 'Sửa biến' })).getByLabelText(/Tên biến/), 'X')

    await user.click(screen.getByRole('button', { name: 'Thêm biến' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Bỏ thay đổi chưa lưu?')
    await user.click(screen.getByRole('button', { name: 'Tiếp tục chỉnh sửa' }))
    expect(screen.getByRole('form', { name: 'Sửa biến' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Thêm biến' }))
    await user.click(await screen.findByRole('button', { name: 'Bỏ thay đổi' }))
    expect(await screen.findByRole('form', { name: 'Thêm biến' })).toBeInTheDocument()
  })
})

describe('ModbusRegisterReader', () => {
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
