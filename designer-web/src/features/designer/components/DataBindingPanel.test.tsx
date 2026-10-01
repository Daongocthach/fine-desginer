import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import type { DesignerTag, DesignerWidget } from '@/features/widgets/types'
import { DataBindingPanel } from './DataBindingPanel'

vi.mock('@/features/tags/hooks', () => ({
  useProjectTags: () => ({ data: [], isLoading: false, error: null }),
}))

const tags = Array.from({ length: 1000 }, (_, index) => ({
  id: `t${index}`,
  projectId: 'p',
  name: `Tag_${index}`,
  dataType: 'FLOAT',
  address: `ns=2;s=N${index}`,
})) as unknown as DesignerTag[]

const widget = {
  id: 'w',
  type: 'OPCUA_DASHBOARD',
  x: 0,
  y: 0,
  width: 10,
  height: 10,
  rotation: 0,
  zIndex: 0,
  visible: true,
  locked: false,
  config: {},
  bindings: tags.map((tag, index) => ({
    id: `b${index}`,
    widgetId: 'w',
    tagId: tag.id,
    property: 'value',
    bindingType: 'READ',
  })),
} as unknown as DesignerWidget

describe('DataBindingPanel with 1000 bindings', () => {
  it('mounts one page of rows and no tag options while closed', () => {
    renderWithProviders(<DataBindingPanel projectId="p" widget={widget} tags={tags} onChange={() => {}} />)
    expect(screen.getAllByRole('button', { name: /Xóa liên kết/ })).toHaveLength(10)
    expect(screen.queryAllByRole('option')).toHaveLength(0)
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0)
  })

  it('pages and filters bindings', () => {
    renderWithProviders(<DataBindingPanel projectId="p" widget={widget} tags={tags} onChange={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp' }))
    expect(screen.getByRole('button', { name: 'Xóa liên kết 11' })).toBeInTheDocument()

    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Tag_999' } })
    expect(screen.getAllByRole('button', { name: /Xóa liên kết/ })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Xóa liên kết 1000' })).toBeInTheDocument()
  })

  it('removes the right binding from a later page', () => {
    const onChange = vi.fn()
    renderWithProviders(<DataBindingPanel projectId="p" widget={widget} tags={tags} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp' }))
    fireEvent.click(screen.getByRole('button', { name: 'Xóa liên kết 11' }))
    const next = onChange.mock.calls[0][0] as { id: string }[]
    expect(next).toHaveLength(999)
    expect(next.some((binding) => binding.id === 'b10')).toBe(false)
  })
})
