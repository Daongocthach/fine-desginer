import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget, WidgetPatch } from '@/features/widgets/types'
import { WidgetDesignPanel } from './WidgetDesignPanel'

vi.mock('@/features/tags/hooks', () => ({
  useProjectTags: () => ({ data: [], isLoading: false }),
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
    columns: [{ id: 'c1', label: 'Thiết bị', kind: 'text' }],
    rows: [{ id: 'r1', cells: { c1: { text: 'Lò 1' } } }],
  },
}

function renderPanel() {
  const onChange = vi.fn<(patch: WidgetPatch) => void>()
  renderWithProviders(
    <WidgetDesignPanel widget={table} widgets={[table]} projectId="p1" onChange={onChange} onConfigChange={vi.fn()} />,
  )
  expect(screen.queryByRole('button', { name: 'Thêm hàng' })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Mở trình sửa bảng' }))
  return onChange
}

describe('WidgetDesignPanel – TAG_TABLE', () => {
  it('adds a row from the Design tab', () => {
    const onChange = renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Thêm hàng' }))
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    const rows = onChange.mock.calls[0][0].config?.rows as Array<{ id: string }>
    expect(rows).toHaveLength(2)
    expect(rows[0]).toEqual({ id: 'r1', cells: { c1: { text: 'Lò 1' } } })
  })

  it('adds a column from the table editor', () => {
    const onChange = renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Thêm cột' }))
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }))
    expect(onChange.mock.calls[0][0].config?.columns).toEqual([
      { id: 'c1', label: 'Thiết bị', kind: 'text' },
      expect.objectContaining({ kind: 'text' }),
    ])
  })
})
