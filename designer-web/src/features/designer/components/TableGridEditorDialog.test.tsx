import { fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '@/features/widgets/types'
import { TableGridEditorDialog } from './TableGridEditorDialog'

vi.mock('@/features/tags/hooks', () => ({
  useProjectTags: () => ({ data: [{ id: 'tag-1', name: 'Temperature', projectId: 'p1' }], isLoading: false }),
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
  it('adds tags to the draft without applying early', () => {
    const { onApply } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Thêm từ tag…' }))
    fireEvent.click(screen.getByRole('checkbox', { name: /Temperature/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Thêm 1 hàng' }))
    expect(onApply).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    expect(onApply.mock.calls[0][0].config.rows).toHaveLength(2)
    expect(onApply.mock.calls[0][0].bindings).toHaveLength(2)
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
})
