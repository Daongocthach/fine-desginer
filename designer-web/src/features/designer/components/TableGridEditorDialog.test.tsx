import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '@/features/widgets/types'
import { TableGridEditorDialog } from './TableGridEditorDialog'

vi.mock('@/features/tags/hooks', () => ({
  useProjectTags: () => ({ data: [{ id: 'tag-1', name: 'Temperature', projectId: 'p1' }], isLoading: false }),
  useProjectTagSummary: () => ({ data: undefined }),
}))
const widget: DesignerWidget = {
  id: 'table',
  type: 'TAG_TABLE',
  x: 0,
  y: 0,
  width: 400,
  height: 200,
  rotation: 0,
  zIndex: 0,
  config: {
    cellStyles: { 'b:r1:c1': { align: 'right', color: '#ff0000' } },
    columns: [
      { id: 'c1', label: 'Name' },
      { id: 'c2', label: 'Value', kind: 'value' },
    ],
    rows: [{ id: 'r1', cells: { c1: { text: 'Pump' }, c2: { text: 'Offline' } } }],
  },
  bindings: [{ property: 'cell_r1_c2', tagId: 'tag-1' }],
}
function setup() {
  const onApply = vi.fn()
  const onOpenChange = vi.fn()
  renderWithProviders(
    <TableGridEditorDialog open widget={widget} projectId="p1" onApply={onApply} onOpenChange={onOpenChange} />,
  )
  return { onApply, onOpenChange }
}
function paste(value: string) {
  fireEvent.paste(screen.getByRole('textbox', { name: 'Hàng 1 · Name' }), { clipboardData: { getData: () => value } })
}
describe('TableGridEditorDialog', () => {
  it('protects a draft on close and only applies it explicitly', () => {
    const { onApply, onOpenChange } = setup()
    fireEvent.change(screen.getByRole('textbox', { name: 'Hàng 1 · Name' }), { target: { value: 'Changed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(onApply).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục sửa' }))
    expect(screen.getByRole('textbox', { name: 'Hàng 1 · Name' })).toHaveValue('Changed')
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    expect(onApply.mock.calls[0][0].config.rows[0].cells.c1.text).toBe('Changed')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
  it('closes an untouched draft directly', () => {
    const { onOpenChange } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })
  it('pastes a range while preserving bindings and fallback text', () => {
    const { onApply } = setup()
    paste('Motor\tReplacement\nFan\t42')
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    const patch = onApply.mock.calls[0][0]
    expect(patch.config.rows[0].cells).toEqual({ c1: { text: 'Motor' }, c2: { text: 'Offline' } })
    expect(patch.config.rows[1].cells).toEqual({ c1: { text: 'Fan' }, c2: { text: '42' } })
    expect(patch.bindings).toEqual(widget.bindings)
  })
  it('aligns the whole column and clears cell alignment overrides only', () => {
    const { onApply } = setup()
    fireEvent.click(screen.getByRole('radio', { name: 'Căn giữa cả cột' }))
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    const config = onApply.mock.calls[0][0].config
    expect(config.columns[0].align).toBe('center')
    expect(config.cellStyles['b:r1:c1']).toEqual({ color: '#ff0000' })
  })
  it('loads the variables on demand, filters them and binds one to the selected cell', () => {
    const { onApply } = setup()
    expect(screen.queryByRole('textbox', { name: 'Tìm biến' })).not.toBeInTheDocument()
    fireEvent.focus(screen.getByRole('textbox', { name: 'Hàng 1 · Name' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Biến' }))
    expect(screen.getByText('Gắn vào: Hàng 1 · Name')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('textbox', { name: 'Tìm biến' }), { target: { value: 'nothing' } })
    expect(screen.getByText('Không có biến phù hợp')).toBeInTheDocument()
    fireEvent.change(screen.getByRole('textbox', { name: 'Tìm biến' }), { target: { value: 'temp' } })
    fireEvent.click(within(screen.getByRole('list', { name: 'Biến' })).getByRole('button', { name: /Temperature/ }))
    expect(onApply).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    expect(onApply.mock.calls[0][0].bindings).toContainEqual(
      expect.objectContaining({ property: 'cell_r1_c1', tagId: 'tag-1' }),
    )
  })

  it('binds a variable dropped onto a cell', () => {
    const { onApply } = setup()
    fireEvent.click(screen.getByRole('tab', { name: 'Biến' }))
    const cell = screen.getByRole('textbox', { name: 'Hàng 1 · Name' }).closest('td') as HTMLElement
    const dataTransfer = { types: ['application/x-fine-table-tag'], getData: () => 'tag-1' }
    fireEvent.dragOver(cell, { dataTransfer })
    fireEvent.drop(cell, { dataTransfer })
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    expect(onApply.mock.calls[0][0].bindings).toContainEqual(
      expect.objectContaining({ property: 'cell_r1_c1', tagId: 'tag-1' }),
    )
  })

  it('always applies a hand-made table, with no tag-list source to choose', () => {
    const { onApply } = setup()
    expect(screen.queryByRole('combobox', { name: 'Nguồn hàng' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Thêm từ tag…' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    expect(onApply.mock.calls[0][0].config.rowSource).toBe('cells')
  })
  it('reports truncated paste data', () => {
    setup()
    paste(Array.from({ length: 9 }, (_, index) => String(index)).join('\t'))
    expect(screen.getByRole('alert')).toHaveTextContent('Dữ liệu vượt giới hạn')
  })
  it('supports Tab into a tag cell and Enter to add a row', async () => {
    setup()
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Hàng 1 · Name' }), { key: 'Tab' })
    const bound = screen.getByRole('button', { name: 'Hàng 1 · Value: Temperature' })
    await waitFor(() => expect(bound).toHaveFocus())
    fireEvent.keyDown(bound, { key: 'Enter' })
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Hàng 2 · Value' })).toHaveFocus())
  })

  const menuAt = (label: string, tag: 'th' | 'td' = 'td') =>
    fireEvent.contextMenu(screen.getByRole('textbox', { name: label }).closest(tag) as HTMLElement)
  const pick = (name: string) => fireEvent.click(screen.getByRole('menuitem', { name }))

  it('deletes a column and its tag bindings from the right-click menu of its header', () => {
    const { onApply } = setup()
    menuAt('Tên cột 2', 'th')
    expect(screen.queryByRole('menuitem', { name: 'Xóa hàng' })).not.toBeInTheDocument()
    pick('Xóa cột')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    const patch = onApply.mock.calls[0][0]
    expect(patch.config.columns).toHaveLength(1)
    expect(patch.bindings).toEqual([])
  })

  it('moves a column from the menu of one of its cells', () => {
    const { onApply } = setup()
    menuAt('Hàng 1 · Name')
    pick('Đưa cột sang phải')
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    expect(onApply.mock.calls[0][0].config.columns.map((column: { id: string }) => column.id)).toEqual(['c2', 'c1'])
  })

  it('inserts a row above, moves it and deletes a row from the menu of a row number', () => {
    const { onApply } = setup()
    fireEvent.contextMenu(screen.getAllByRole('rowheader')[0])
    pick('Chèn hàng phía trên')
    expect(screen.getAllByRole('rowheader')).toHaveLength(2)
    fireEvent.contextMenu(screen.getAllByRole('rowheader')[0])
    expect(screen.getByRole('menuitem', { name: 'Đưa hàng lên' })).toHaveAttribute('aria-disabled', 'true')
    pick('Đưa hàng xuống')
    fireEvent.contextMenu(screen.getAllByRole('rowheader')[1])
    pick('Xóa hàng')
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    // The original row (with its cells) is the one that is left.
    expect(onApply.mock.calls[0][0].config.rows).toHaveLength(1)
    expect(onApply.mock.calls[0][0].config.rows[0].id).toBe('r1')
  })

  it('adds a row and a column from the buttons after the last row and column', () => {
    const { onApply } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Thêm hàng' }))
    fireEvent.click(screen.getByRole('button', { name: 'Thêm cột' }))
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    const config = onApply.mock.calls[0][0].config
    expect(config.rows).toHaveLength(2)
    expect(config.columns).toHaveLength(3)
  })

  it('closes the menu with Escape', () => {
    setup()
    menuAt('Hàng 1 · Name')
    expect(screen.getByRole('menu')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('sets a column width by dragging the edge of its header', () => {
    const { onApply } = setup()
    const handle = screen.getByRole('separator', { name: /Name/ })
    fireEvent(handle, new MouseEvent('pointerdown', { bubbles: true, clientX: 100 }))
    fireEvent(window, new MouseEvent('pointermove', { clientX: 220 }))
    fireEvent(window, new MouseEvent('pointerup'))
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    // jsdom measures every cell as 0px wide, so the width is the drag distance.
    expect(onApply.mock.calls[0][0].config.columns[0].width).toBe(120)
  })

  it('edits table-level settings beside the grid and applies them with the cells', () => {
    const { onApply } = setup()
    fireEvent.click(screen.getByRole('tab', { name: 'Giao diện' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Viền ngoài bảng' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Hiển thị hàng tiêu đề cột' }))
    expect(onApply).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    const config = onApply.mock.calls[0][0].config
    expect(config.showBorder).toBe(false)
    expect(config.showColumnHeader).toBe(false)
    expect(config.rows[0].cells.c1.text).toBe('Pump')
  })

  it('shows the colors of the selected cell and resets them to the table colors', () => {
    const { onApply } = setup()
    fireEvent.focus(screen.getByRole('textbox', { name: 'Hàng 1 · Name' }))
    expect(screen.getByLabelText('Màu chữ của ô')).toBeInTheDocument()
    expect(screen.getByLabelText('Màu nền của ô')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Về màu của bảng' }))
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    // The color override is gone; the alignment override of the cell stays.
    expect(onApply.mock.calls[0][0].config.cellStyles['b:r1:c1']).toEqual({ align: 'right' })
  })

  it('sets the height of every body row by dragging a row number', () => {
    const { onApply } = setup()
    const handle = screen.getByRole('separator', { name: 'Kéo để đổi chiều cao các hàng' })
    fireEvent(handle, new MouseEvent('pointerdown', { bubbles: true, clientY: 100 }))
    fireEvent(window, new MouseEvent('pointermove', { clientY: 118 }))
    fireEvent(window, new MouseEvent('pointerup'))
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    // The default row height is 32px; every row follows the dragged one.
    expect(onApply.mock.calls[0][0].config.rowHeight).toBe(50)
  })

  /** jsdom has no layout: every column header is 100px wide and every row 40px high. */
  function mockGridRects() {
    return vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const column = this.dataset.columnIndex
      const row = this.dataset.rowIndex
      const left = column !== undefined ? Number(column) * 100 : 0
      const top = row !== undefined ? Number(row) * 40 : 0
      return {
        left,
        right: left + 100,
        top,
        bottom: top + 40,
        width: 100,
        height: 40,
        x: left,
        y: top,
        toJSON: () => ({}),
      }
    })
  }

  // The drag grip on top of a column header (its hint is a tooltip, not a `title`).
  const columnGrip = (label: string) =>
    screen
      .getByRole('textbox', { name: label })
      .closest('th')
      ?.querySelector('[data-drag-grip="column"]') as HTMLElement

  it('moves a column by pressing its grip and dragging it past the next column', () => {
    const spy = mockGridRects()
    const { onApply } = setup()
    fireEvent(columnGrip('Tên cột 1'), new MouseEvent('pointerdown', { bubbles: true, clientX: 50 }))
    fireEvent(window, new MouseEvent('pointermove', { clientX: 160 }))
    fireEvent(window, new MouseEvent('pointerup'))
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    expect(onApply.mock.calls[0][0].config.columns.map((column: { id: string }) => column.id)).toEqual(['c2', 'c1'])
    spy.mockRestore()
  })

  it('does not move anything for a plain click on a column grip', () => {
    const spy = mockGridRects()
    const { onApply } = setup()
    const grip = columnGrip('Tên cột 1')
    fireEvent(grip, new MouseEvent('pointerdown', { bubbles: true, clientX: 50 }))
    fireEvent(window, new MouseEvent('pointermove', { clientX: 52 }))
    fireEvent(window, new MouseEvent('pointerup'))
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    expect(onApply.mock.calls[0][0].config.columns.map((column: { id: string }) => column.id)).toEqual(['c1', 'c2'])
    spy.mockRestore()
  })

  it('moves a row by pressing its number and dragging it down', () => {
    const spy = mockGridRects()
    const { onApply } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Thêm hàng' }))
    const first = screen.getAllByRole('rowheader')[0]
    fireEvent(first, new MouseEvent('pointerdown', { bubbles: true, clientY: 20 }))
    fireEvent(window, new MouseEvent('pointermove', { clientY: 60 }))
    fireEvent(window, new MouseEvent('pointerup'))
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    expect(onApply.mock.calls[0][0].config.rows[1].id).toBe('r1')
    spy.mockRestore()
  })

  it('undoes and redoes draft edits from the toolbar and with Ctrl+Z / Ctrl+Y', () => {
    const { onApply } = setup()
    const toolbar = screen.getByRole('toolbar', { name: 'Công cụ bảng' })
    const undo = within(toolbar).getByRole('button', { name: 'Hoàn tác (Ctrl+Z)' })
    expect(undo).toBeDisabled()
    fireEvent.change(screen.getByRole('textbox', { name: 'Hàng 1 · Name' }), { target: { value: 'Changed' } })
    expect(screen.getByText('Chưa áp dụng')).toBeInTheDocument()
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Chèn hàng phía dưới' }))
    expect(screen.getAllByRole('rowheader')).toHaveLength(2)
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Hàng 1 · Name' }), { key: 'z', ctrlKey: true })
    expect(screen.getAllByRole('rowheader')).toHaveLength(1)
    fireEvent.click(undo)
    expect(screen.getByRole('textbox', { name: 'Hàng 1 · Name' })).toHaveValue('Pump')
    expect(screen.queryByText('Chưa áp dụng')).not.toBeInTheDocument()
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Hàng 1 · Name' }), { key: 'y', ctrlKey: true })
    expect(screen.getByRole('textbox', { name: 'Hàng 1 · Name' })).toHaveValue('Changed')
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Hàng 1 · Name' }), { key: 'Enter', ctrlKey: true })
    expect(onApply.mock.calls[0][0].config.rows).toHaveLength(1)
    expect(onApply.mock.calls[0][0].config.rows[0].cells.c1.text).toBe('Changed')
  })

  it('deletes the selected row and column and clears a tag cell from the toolbar', () => {
    const { onApply } = setup()
    const toolbar = screen.getByRole('toolbar', { name: 'Công cụ bảng' })
    fireEvent.focus(screen.getByRole('button', { name: 'Hàng 1 · Value: Temperature' }))
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Xóa nội dung ô' }))
    expect(screen.getByRole('textbox', { name: 'Hàng 1 · Value' })).toHaveValue('Offline')
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Xóa cột' }))
    expect(within(toolbar).getByRole('button', { name: 'Xóa cột' })).toBeDisabled()
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Xóa hàng' }))
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    const patch = onApply.mock.calls[0][0]
    expect(patch.config.columns.map((column: { id: string }) => column.id)).toEqual(['c1'])
    expect(patch.config.rows).toHaveLength(0)
    expect(patch.bindings).toEqual([])
  })

  it('moves between cells with the arrow keys and unbinds a tag cell with Delete', async () => {
    const { onApply } = setup()
    const name = screen.getByRole('textbox', { name: 'Hàng 1 · Name' }) as HTMLInputElement
    name.setSelectionRange(name.value.length, name.value.length)
    fireEvent.keyDown(name, { key: 'ArrowRight' })
    const bound = screen.getByRole('button', { name: 'Hàng 1 · Value: Temperature' })
    await waitFor(() => expect(bound).toHaveFocus())
    fireEvent.keyDown(bound, { key: 'ArrowUp' })
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Tên cột 2' })).toHaveFocus())
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Tên cột 2' }), { key: 'ArrowDown' })
    await waitFor(() => expect(bound).toHaveFocus())
    fireEvent.keyDown(bound, { key: 'Delete' })
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    expect(onApply.mock.calls[0][0].bindings).toEqual([])
  })

  it('binds variables to a column top to bottom by clicking them one after another', () => {
    const { onApply } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Thêm hàng' }))
    fireEvent.focus(screen.getByRole('textbox', { name: 'Hàng 1 · Name' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Biến' }))
    const list = screen.getByRole('list', { name: 'Biến' })
    fireEvent.click(within(list).getByRole('button', { name: /Temperature/ }))
    expect(screen.getByText('Gắn vào: Hàng 2 · Name')).toBeInTheDocument()
    fireEvent.click(within(list).getByRole('button', { name: /Temperature/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    const patch = onApply.mock.calls[0][0]
    const rowIds = patch.config.rows.map((row: { id: string }) => row.id)
    expect(patch.bindings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ property: `cell_${rowIds[0]}_c1`, tagId: 'tag-1' }),
        expect.objectContaining({ property: `cell_${rowIds[1]}_c1`, tagId: 'tag-1' }),
      ]),
    )
  })
})
