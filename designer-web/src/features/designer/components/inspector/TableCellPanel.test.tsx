import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget, WidgetPatch } from '@/features/widgets/types'
import { TableCellPanel } from './TableCellPanel'

vi.mock('@/features/tags/hooks', () => ({
  useProjectTags: () => ({ data: [{ id: 'tag-1', name: 'Nhiệt độ lò', projectId: 'p1' }], isLoading: false }),
}))

const table: DesignerWidget = {
  id: 'w1',
  type: 'TAG_TABLE',
  name: 'Bảng lò',
  x: 0,
  y: 0,
  width: 400,
  height: 200,
  rotation: 0,
  zIndex: 0,
  config: {
    columns: [
      { id: 'c1', label: 'Thiết bị', kind: 'text' },
      { id: 'v1', label: 'Nhiệt độ', kind: 'value' },
    ],
    rows: [{ id: 'r1', cells: { c1: { text: 'Lò 1' } } }],
    cellStyles: { 'b:r1:c1': { fontWeight: 700 } },
  },
  bindings: [{ property: 'cell_r1_v1', tagId: 'tag-1' }],
}

function renderPanel(cellKey: string, widget = table) {
  const onChange = vi.fn<(patch: WidgetPatch, historyGroup: string) => void>()
  const onBack = vi.fn()
  renderWithProviders(
    <TableCellPanel widget={widget} cellKey={cellKey} projectId="p1" onChange={onChange} onBack={onBack} />,
  )
  return { onChange, onBack }
}

describe('TableCellPanel', () => {
  it('shows the path Table > cell and goes back to the table', () => {
    const { onBack } = renderPanel('b:r1:c1')
    const path = screen.getByRole('navigation', { name: 'Đường dẫn chọn' })
    expect(path).toHaveTextContent('Bảng lò')
    expect(path).toHaveTextContent('Hàng 1 · Thiết bị')
    fireEvent.click(screen.getByRole('button', { name: /Bảng lò/ }))
    expect(onBack).toHaveBeenCalled()
  })

  it('edits the text of a body cell in the table rows', () => {
    const { onChange } = renderPanel('b:r1:c1')
    fireEvent.change(screen.getByDisplayValue('Lò 1'), { target: { value: 'Lò 2' } })
    const [patch, group] = onChange.mock.calls.at(-1)!
    expect(patch.config?.rows).toEqual([{ id: 'r1', cells: { c1: { text: 'Lò 2' } } }])
    // The cell style survives a content edit.
    expect(patch.config?.cellStyles).toEqual({ 'b:r1:c1': { fontWeight: 700 } })
    expect(group).toBe('cell:w1:b:r1:c1:text')
  })

  it('stores Text style edits as overrides of that cell only, and resets them', () => {
    const { onChange } = renderPanel('b:r1:c1')
    fireEvent.click(screen.getByRole('radio', { name: 'Căn phải' }))
    expect(onChange.mock.calls.at(-1)![0].config?.cellStyles).toEqual({
      'b:r1:c1': { fontWeight: 700, align: 'right' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Đưa ô về mặc định của bảng/ }))
    expect(onChange.mock.calls.at(-1)![0].config?.cellStyles).toEqual({})
  })

  it('edits the header label of a header cell', () => {
    const { onChange } = renderPanel('h:v1')
    expect(screen.getByRole('navigation', { name: 'Đường dẫn chọn' })).toHaveTextContent('Tiêu đề · Nhiệt độ')
    fireEvent.change(screen.getByLabelText('Chữ tiêu đề'), { target: { value: 'Nhiệt độ (°C)' } })
    const columns = onChange.mock.calls.at(-1)![0].config?.columns as Array<{ label: string }>
    expect(columns.map((column) => column.label)).toEqual(['Thiết bị', 'Nhiệt độ (°C)'])
  })

  it('shows the tag binding of a bound cell', () => {
    renderPanel('b:r1:v1')
    expect(screen.getByRole('button', { name: 'Bỏ gắn tag ô Nhiệt độ' })).toBeInTheDocument()
  })

  it('aligns the whole column from any of its cells in one click', () => {
    const { onChange } = renderPanel('b:r1:c1', {
      ...table,
      config: {
        ...table.config,
        cellStyles: { 'b:r1:c1': { align: 'right', fontWeight: 700 }, 'h:c1': { align: 'center' } },
      },
    })
    fireEvent.click(screen.getByRole('radio', { name: 'Căn giữa cả cột' }))
    const [patch] = onChange.mock.calls.at(-1)!
    expect((patch.config?.columns as Array<{ id: string; align?: string }>)[0]).toMatchObject({
      id: 'c1',
      align: 'center',
    })
    // Cell alignments of the column are dropped so every cell follows the column.
    expect(patch.config?.cellStyles).toEqual({ 'b:r1:c1': { fontWeight: 700 } })
  })

  it('edits the whole column from its header: text style and value rules', () => {
    const { onChange } = renderPanel('h:v1')
    expect(screen.getByText('Cột · Nhiệt độ')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Thêm quy tắc/ }))
    expect(onChange.mock.calls.at(-1)![0].config?.columnRules).toEqual({
      'c:v1': [{ op: 'eq', value: '', color: '#DC2626' }],
    })
  })

  it('opens the column settings from a body cell', () => {
    const onSelectCell = vi.fn()
    renderWithProviders(
      <TableCellPanel
        widget={table}
        cellKey="b:r1:v1"
        projectId="p1"
        onChange={vi.fn()}
        onBack={vi.fn()}
        onSelectCell={onSelectCell}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Chỉnh cả cột Nhiệt độ' }))
    expect(onSelectCell).toHaveBeenCalledWith('h:v1')
  })

  it('tells when the cell no longer exists', () => {
    renderPanel('b:r9:c1')
    expect(screen.getByText('Ô này không còn trong bảng.')).toBeInTheDocument()
  })

  it('renders typography labels for font weight, font size, and underline toggle', () => {
    renderPanel('b:r1:c1')
    expect(screen.getByText('Độ đậm')).toBeInTheDocument()
    expect(screen.getByText('Cỡ chữ')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Gạch chân' })).toHaveAttribute('aria-pressed')
  })
})
