import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget, WidgetPatch } from '@/features/widgets/types'
import { TagTableEditor } from './TagTableEditor'

vi.mock('@/features/tags/hooks', () => ({
  useProjectTags: () => ({ data: [{ id: 'tag-1', name: 'Nhiệt độ lò', projectId: 'p1' }], isLoading: false }),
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

function renderEditor(widget = table) {
  const onChange = vi.fn<(patch: WidgetPatch) => void>()
  renderWithProviders(<TagTableEditor widget={widget} projectId="p1" onChange={onChange} />)
  return onChange
}

describe('TagTableEditor', () => {
  it('adds a value column while keeping the other config', () => {
    const onChange = renderEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Thêm cột giá trị' }))
    const patch = onChange.mock.calls[0][0]
    expect(patch.config?.title).toBe('Lò')
    expect(patch.config?.columns).toEqual([
      { id: 'c1', label: 'Thiết bị', kind: 'text' },
      { id: 'v1', label: 'Nhiệt độ', kind: 'value' },
      expect.objectContaining({ label: 'Giá trị', kind: 'value' }),
    ])
    expect(patch.bindings).toHaveLength(2)
  })

  it('deleting a column removes its cell bindings but keeps other bindings', () => {
    const onChange = renderEditor()
    fireEvent.click(screen.getByRole('button', { name: 'Xóa cột Nhiệt độ' }))
    const patch = onChange.mock.calls[0][0]
    expect(patch.config?.columns).toEqual([{ id: 'c1', label: 'Thiết bị', kind: 'text' }])
    expect(patch.bindings).toEqual([{ property: 'visible', tagId: 'tag-visible' }])
  })

  it('edits the static text of a cell', () => {
    const onChange = renderEditor()
    fireEvent.click(screen.getByRole('button', { name: /Lò 1/ }))
    fireEvent.change(screen.getByLabelText('Thiết bị'), { target: { value: 'Lò 2' } })
    expect(onChange.mock.calls.at(-1)?.[0].config?.rows).toEqual([{ id: 'r1', cells: { c1: { text: 'Lò 2' } } }])
  })

  it('unbinds the tag of a cell', () => {
    const onChange = renderEditor()
    fireEvent.click(screen.getByRole('button', { name: /Lò 1/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ gắn tag ô Nhiệt độ' }))
    expect(onChange.mock.calls.at(-1)?.[0].bindings).toEqual([{ property: 'visible', tagId: 'tag-visible' }])
  })
})
