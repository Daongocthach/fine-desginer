import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import type { DesignerTag, DesignerWidget } from '@/features/widgets/types'
import { DataBindingPanel } from './DataBindingPanel'

beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false
  Element.prototype.releasePointerCapture ??= () => undefined
  Element.prototype.scrollIntoView ??= () => undefined
})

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

  it('adds a binding from the header button even when bindings exist', () => {
    renderWithProviders(<DataBindingPanel projectId="p" widget={widget} tags={tags} onChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'Thêm liên kết biến' })).toBeEnabled()
  })

  it('pages and filters bindings', () => {
    renderWithProviders(<DataBindingPanel projectId="p" widget={widget} tags={tags} onChange={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp' }))
    expect(screen.getByRole('button', { name: 'Xóa liên kết 11' })).toBeInTheDocument()

    fireEvent.change(screen.getByRole('textbox', { name: /Lọc liên kết/ }), { target: { value: 'Tag_999' } })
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

  it('disables WRITE and TWO_WAY for non-writable property/widget and enables for SWITCH with READ_WRITE tag', async () => {
    const textWidget = {
      id: 'w1',
      type: 'TEXT',
      bindings: [{ id: 'b1', widgetId: 'w1', tagId: 't1', property: 'text', bindingType: 'READ' }],
      config: {},
    } as unknown as DesignerWidget

    const textTags = [
      { id: 't1', projectId: 'p', name: 'TextTag', dataType: 'STRING', access: 'READ_WRITE' },
    ] as unknown as DesignerTag[]

    const { unmount } = renderWithProviders(
      <DataBindingPanel projectId="p" widget={textWidget} tags={textTags} onChange={() => {}} />,
    )

    // The direction is a radio strip on the binding card: writing is disabled for a text.
    expect(screen.getByRole('radio', { name: '↓ Đọc' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: '↑ Ghi' })).toBeDisabled()
    expect(screen.getByRole('radio', { name: '⇄ 2 chiều' })).toBeDisabled()

    unmount()

    const switchWidget = {
      id: 'w2',
      type: 'SWITCH',
      bindings: [{ id: 'b2', widgetId: 'w2', tagId: 't2', property: 'value', bindingType: 'READ' }],
      config: {},
    } as unknown as DesignerWidget

    const switchTags = [
      { id: 't2', projectId: 'p', name: 'SwitchTag', dataType: 'BOOL', access: 'READ_WRITE' },
    ] as unknown as DesignerTag[]

    const onSwitchChange = vi.fn()
    renderWithProviders(
      <DataBindingPanel projectId="p" widget={switchWidget} tags={switchTags} onChange={onSwitchChange} />,
    )

    expect(screen.getByRole('radio', { name: '↑ Ghi' })).toBeEnabled()
    expect(screen.getByRole('radio', { name: '⇄ 2 chiều' })).toBeEnabled()
    fireEvent.click(screen.getByRole('radio', { name: '⇄ 2 chiều' }))
    expect(onSwitchChange).toHaveBeenCalledWith([expect.objectContaining({ bindingType: 'TWO_WAY' })])
  })
})
