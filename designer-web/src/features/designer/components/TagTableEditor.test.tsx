import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget, WidgetPatch } from '@/features/widgets/types'
import { TagTableEditor } from './TagTableEditor'

vi.mock('@/features/tags/hooks', () => ({
  useProjectTags: () => ({ data: [{ id: 'tag-1', name: 'Nhiệt độ lò', projectId: 'p1' }], isLoading: false }),
  useProjectTagSummary: () => ({ data: undefined }),
}))

const table: DesignerWidget = {
  id: 'w1',
  type: 'TAG_TABLE',
  x: 0,
  y: 0,
  width: 400,
  height: 200,
  rotation: 0,
  zIndex: 0,
  config: {
    title: 'Lò',
    columns: [
      { id: 'c1', label: 'Thiết bị', kind: 'text' },
      { id: 'v1', label: 'Nhiệt độ', kind: 'value' },
    ],
    rows: [{ id: 'r1', cells: { c1: { text: 'Lò 1' } } }],
  },
  bindings: [
    { property: 'visible', tagId: 'tag-visible' },
    { property: 'cell_r1_v1', tagId: 'tag-1' },
  ],
}

function renderEditor() {
  const onChange = vi.fn<(patch: WidgetPatch) => void>()
  renderWithProviders(<TagTableEditor widget={table} projectId="p1" onChange={onChange} />)
  return onChange
}

describe('TagTableEditor', () => {
  it('shows only a button that opens the table editor dialog', () => {
    const onChange = renderEditor()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mở trình sửa bảng' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('applies the draft as one patch that keeps the other config and bindings', () => {
    const onChange = renderEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Mở trình sửa bảng' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Hàng 1 · Thiết bị' }), { target: { value: 'Lò 2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    expect(onChange).toHaveBeenCalledTimes(1)
    const patch = onChange.mock.calls[0][0]
    expect(patch.config?.title).toBe('Lò')
    expect(patch.config?.rows).toEqual([{ id: 'r1', cells: { c1: { text: 'Lò 2' } } }])
    expect(patch.bindings).toEqual(table.bindings)
  })
})
