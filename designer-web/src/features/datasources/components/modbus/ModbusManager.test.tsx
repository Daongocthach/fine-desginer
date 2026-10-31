import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as tagServices from '@/features/tags/services'
import type { Tag, TagValueSnapshot } from '@/features/tags/types'
import { ApiError } from '@/services/api'
import { renderWithProviders } from '@/test/render'
import * as services from '../../services'
import type { Datasource, ModbusReadResult } from '../../types'
import { ModbusManagerDialog } from './ModbusManagerDialog'

vi.mock('../../services', () => ({
  readModbus: vi.fn(),
  writeModbus: vi.fn(),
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

function renderManager(
  tags: Tag[] = [],
  tab: 'tags' | 'reader' = 'tags',
  canEdit = true,
  values: TagValueSnapshot = {},
) {
  vi.mocked(tagServices.listProjectTags).mockResolvedValue(tags)
  vi.mocked(tagServices.readTagValues).mockResolvedValue({
    values,
    errors: [],
    mode: 'live',
    timestamp: new Date().toISOString(),
  })
  const onClose = vi.fn()
  renderWithProviders(
    <ModbusManagerDialog
      datasource={datasource}
      projectId="p1"
      canEdit={canEdit}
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
    expect(screen.getByRole('button', { name: 'Kết nối · Chưa kiểm tra' })).toBeInTheDocument()
  })

  it('lists tags read-only for a viewer, and shows "—" instead of 0 before any reading', async () => {
    renderManager([tag], 'tags', false)
    const row = (await screen.findByText('Speed')).closest('tr')!
    expect(within(row).getByText('HR')).toBeInTheDocument()
    expect(within(row).getByText('0')).toBeInTheDocument()
    expect(within(row).getByText('INT16')).toBeInTheDocument()
    expect(within(row).getAllByText('—').length).toBeGreaterThan(0)
    expect(within(row).getByText('Chưa có dữ liệu')).toBeInTheDocument()
    expect(within(row).queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Thêm biến' })).not.toBeInTheDocument()
  })

  it('shows live values with at most 2 decimals', async () => {
    const reading = { quality: 'GOOD', timestamp: new Date().toISOString(), datasourceId: 'ds-1' }
    renderManager([tag], 'tags', false, { 'tag-1': { ...reading, value: 23.4567 } })
    const row = (await screen.findByText('Speed')).closest('tr')!
    expect(await within(row).findByText('23,46')).toBeInTheDocument()
    expect(within(row).queryByText('23,4567')).not.toBeInTheDocument()
  })

  it('shows every field of a tag as a control in its row', async () => {
    renderManager([tag])
    const row = await screen.findByRole('row', { name: 'Speed' })
    expect(within(row).getByRole('textbox', { name: 'Tên biến' })).toHaveValue('Speed')
    expect(within(row).getByRole('combobox', { name: 'Vùng nhớ' })).toHaveTextContent('HR')
    expect(within(row).getByRole('spinbutton', { name: 'Offset' })).toHaveValue(0)
    expect(within(row).getByRole('combobox', { name: 'Kiểu dữ liệu' })).toHaveTextContent('INT16')
    expect(within(row).getByRole('spinbutton', { name: 'Hệ số nhân' })).toHaveValue(1)
    expect(within(row).getByRole('textbox', { name: 'Đơn vị' })).toHaveValue('rpm')
    expect(within(row).getByText('Chưa có dữ liệu')).toBeInTheDocument()
    // No side panel or second popup.
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(screen.queryByRole('form')).not.toBeInTheDocument()
  })

  it('filters the list by memory area', async () => {
    const coil: Tag = { ...tag, id: 'tag-2', name: 'Pump', address: 'CO:3', dataType: 'BOOL', externalId: 'CO:3:BOOL' }
    const { user } = renderManager([tag, coil])
    await screen.findByRole('row', { name: 'Speed' })
    await user.click(screen.getByRole('radio', { name: /^CO/ }))
    expect(screen.getByRole('row', { name: 'Pump' })).toBeInTheDocument()
    expect(screen.queryByRole('row', { name: 'Speed' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: /Tất cả/ }))
    expect(screen.getByRole('row', { name: 'Speed' })).toBeInTheDocument()
  })

  it('switches between the tag list and the register reader with tabs', async () => {
    const { user } = renderManager([tag])
    await screen.findByRole('row', { name: 'Speed' })
    await user.click(screen.getByRole('tab', { name: /Đọc từ PLC/ }))
    expect(await screen.findByText(/Modbus đọc dữ liệu theo địa chỉ/)).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /Danh sách biến/ }))
    expect(await screen.findByRole('row', { name: 'Speed' })).toBeInTheDocument()
  })

  it('adds a blank row, lets the selects be picked, and saves it', async () => {
    vi.mocked(tagServices.createTag).mockResolvedValue({
      ...tag,
      id: 'tag-2',
      name: 'Pressure',
      address: 'HR:1',
      dataType: 'FLOAT32',
    })
    const { user } = renderManager([tag])
    await screen.findByRole('row', { name: 'Speed' })
    await user.click(screen.getByRole('button', { name: 'Thêm biến' }))

    const row = screen.getByRole('row', { name: 'Biến mới' })
    const nameInput = within(row).getByRole('textbox', { name: 'Tên biến' })
    expect(nameInput).toHaveValue('')
    expect(nameInput).toHaveFocus()
    expect(within(row).getByRole('spinbutton', { name: 'Offset' })).toHaveValue(null)

    await user.type(nameInput, 'Pressure')
    await user.type(within(row).getByRole('spinbutton', { name: 'Offset' }), '1')
    await user.click(within(row).getByRole('combobox', { name: 'Kiểu dữ liệu' }))
    await user.click(await screen.findByRole('option', { name: 'FLOAT32 (2 thanh ghi)' }))
    await user.type(within(row).getByRole('textbox', { name: 'Đơn vị' }), 'bar')
    await user.click(within(row).getByRole('button', { name: 'Lưu biến mới' }))

    await waitFor(() => expect(tagServices.createTag).toHaveBeenCalledTimes(1))
    expect(tagServices.createTag).toHaveBeenCalledWith({
      projectId: 'p1',
      datasourceId: 'ds-1',
      externalId: 'HR:1:FLOAT32',
      name: 'Pressure',
      address: 'HR:1',
      dataType: 'FLOAT32',
      access: 'READ',
      unit: 'bar',
      metadata: { modbus: { configVersion: 1, byteOrder: 'ABCD', scale: 1, valueOffset: 0 } },
    })
    await waitFor(() => expect(screen.queryByRole('row', { name: 'Biến mới' })).not.toBeInTheDocument())
  })

  it('shows errors under a new row instead of saving it when Enter is pressed on empty fields', async () => {
    const { user } = renderManager([tag])
    await screen.findByRole('row', { name: 'Speed' })
    await user.click(screen.getByRole('button', { name: 'Thêm biến' }))
    await user.keyboard('{Enter}')

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    const row = screen.getByRole('row', { name: 'Biến mới' })
    expect(within(row).getByRole('textbox', { name: 'Tên biến' })).toHaveAttribute('aria-invalid', 'true')
    expect(tagServices.createTag).not.toHaveBeenCalled()
  })

  it('rejects a duplicate name in a new row', async () => {
    const { user } = renderManager([tag])
    await screen.findByRole('row', { name: 'Speed' })
    await user.click(screen.getByRole('button', { name: 'Thêm biến' }))
    const row = screen.getByRole('row', { name: 'Biến mới' })
    await user.type(within(row).getByRole('textbox', { name: 'Tên biến' }), 'Speed')
    await user.type(within(row).getByRole('spinbutton', { name: 'Offset' }), '5')
    await user.click(within(row).getByRole('button', { name: 'Lưu biến mới' }))

    expect(await screen.findByText('Tên biến đã tồn tại trên kết nối này.')).toBeInTheDocument()
    expect(tagServices.createTag).not.toHaveBeenCalled()
  })

  it('removes a new row without saving', async () => {
    const { user } = renderManager([tag])
    await screen.findByRole('row', { name: 'Speed' })
    await user.click(screen.getByRole('button', { name: 'Thêm biến' }))
    await user.click(screen.getByRole('button', { name: 'Bỏ dòng biến mới' }))
    expect(screen.queryByRole('row', { name: 'Biến mới' })).not.toBeInTheDocument()
  })

  it('edits an existing tag in its row and saves with Enter, keeping the type and unit', async () => {
    vi.mocked(tagServices.updateTag).mockResolvedValue({ ...tag, name: 'Speed 2' })
    const { user } = renderManager([tag])
    const row = await screen.findByRole('row', { name: 'Speed' })
    const nameInput = within(row).getByRole('textbox', { name: 'Tên biến' })
    await user.clear(nameInput)
    await user.type(nameInput, 'Speed 2{Enter}')

    await waitFor(() => expect(tagServices.updateTag).toHaveBeenCalledTimes(1))
    expect(vi.mocked(tagServices.updateTag).mock.calls[0][0]).toBe('tag-1')
    expect(vi.mocked(tagServices.updateTag).mock.calls[0][1]).toMatchObject({
      name: 'Speed 2',
      address: 'HR:0',
      dataType: 'INT16',
      unit: 'rpm',
    })
  })

  it('reverts unsaved changes of a row', async () => {
    const { user } = renderManager([tag])
    const row = await screen.findByRole('row', { name: 'Speed' })
    const unitInput = within(row).getByRole('textbox', { name: 'Đơn vị' })
    await user.clear(unitInput)
    await user.type(unitInput, 'm/s')
    expect(screen.getByRole('button', { name: 'Lưu 1 dòng' })).toBeInTheDocument()

    await user.click(within(row).getByRole('button', { name: 'Hoàn tác thay đổi của Speed' }))
    expect(unitInput).toHaveValue('rpm')
    expect(screen.queryByRole('button', { name: 'Lưu 1 dòng' })).not.toBeInTheDocument()
    expect(tagServices.updateTag).not.toHaveBeenCalled()
  })

  it('asks before closing with unsaved rows', async () => {
    const { user, onClose } = renderManager([tag])
    await screen.findByRole('row', { name: 'Speed' })
    await user.click(screen.getByRole('button', { name: 'Thêm biến' }))
    await user.type(
      within(screen.getByRole('row', { name: 'Biến mới' })).getByRole('textbox', { name: 'Tên biến' }),
      'Flow',
    )

    await user.click(screen.getByRole('button', { name: 'Đóng' }))
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Bỏ thay đổi chưa lưu?')
    await user.click(screen.getByRole('button', { name: 'Tiếp tục chỉnh sửa' }))
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('row', { name: 'Biến mới' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Đóng' }))
    await user.click(await screen.findByRole('button', { name: 'Bỏ thay đổi' }))
    expect(onClose).toHaveBeenCalledTimes(1)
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

  it('writes directly from the reader without creating tags and refreshes values', async () => {
    vi.mocked(services.readModbus).mockResolvedValue(readResult())
    vi.mocked(services.writeModbus).mockResolvedValue({
      datasourceId: 'ds-1',
      status: 'OK',
      writtenAt: 1,
      latencyMs: 2,
    })
    const { user } = renderManager([], 'reader')
    await user.click(await screen.findByRole('button', { name: 'Đọc thử' }))
    await user.click(await screen.findByRole('button', { name: 'Thao tác tại HR:0' }))
    const input = await screen.findByRole('textbox', { name: /Giá trị mới/ })
    await user.clear(input)
    await user.type(input, '321')
    await user.click(screen.getByRole('button', { name: 'Ghi xuống PLC' }))
    await waitFor(() =>
      expect(services.writeModbus).toHaveBeenCalledWith('p1', 'ds-1', {
        area: 'HR',
        offset: 0,
        dataType: 'UINT16',
        byteOrder: 'ABCD',
        value: '321',
      }),
    )
    expect(tagServices.createTags).not.toHaveBeenCalled()
    await waitFor(() => expect(services.readModbus).toHaveBeenCalledTimes(2))
  })

  it('keeps a failed write open without retrying or refreshing', async () => {
    vi.mocked(services.readModbus).mockResolvedValue(readResult())
    vi.mocked(services.writeModbus).mockRejectedValue(new Error('PLC offline'))
    const { user } = renderManager([], 'reader')
    await user.click(await screen.findByRole('button', { name: 'Đọc thử' }))
    await user.click(await screen.findByRole('button', { name: 'Thao tác tại HR:0' }))
    const input = await screen.findByRole('textbox', { name: /Giá trị mới/ })
    await user.clear(input)
    await user.type(input, '12')
    await user.click(screen.getByRole('button', { name: 'Ghi xuống PLC' }))
    await screen.findByRole('alert')
    expect(input).toHaveValue('12')
    expect(services.writeModbus).toHaveBeenCalledTimes(1)
    expect(services.readModbus).toHaveBeenCalledTimes(1)
  })

  it('hides direct writes for a viewer', async () => {
    vi.mocked(services.readModbus).mockResolvedValue(readResult())
    const { user } = renderManager([], 'reader', false)
    await user.click(await screen.findByRole('button', { name: 'Đọc thử' }))
    await screen.findByRole('table')
    expect(screen.queryByRole('button', { name: /Thao tác tại/ })).not.toBeInTheDocument()
  })

  it('does not offer direct writes for input registers', async () => {
    vi.mocked(services.readModbus).mockResolvedValue(readResult({ area: 'IR' }))
    const { user } = renderManager([], 'reader')
    await user.click(await screen.findByRole('button', { name: 'Đọc thử' }))
    await screen.findByRole('table')
    expect(screen.queryByRole('button', { name: /Thao tác tại/ })).not.toBeInTheDocument()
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
