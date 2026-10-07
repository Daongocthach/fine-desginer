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

    // Open options dropdown trigger
    const menuButtons = screen.getAllByRole('button', { name: '' })
    fireEvent.pointerDown(menuButtons[0])

    const modeTrigger = screen.getByText('Chế độ:').closest('[role="menuitem"]')!
    fireEvent.keyDown(modeTrigger, { key: 'ArrowRight' })

    const writeItem = await screen.findByText('↑ Ghi')
    const twoWayItem = await screen.findByText('⇄ 2 chiều')
    expect(writeItem.closest('[role="menuitem"]')).toHaveAttribute('aria-disabled', 'true')
    expect(twoWayItem.closest('[role="menuitem"]')).toHaveAttribute('aria-disabled', 'true')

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

    renderWithProviders(<DataBindingPanel projectId="p" widget={switchWidget} tags={switchTags} onChange={() => {}} />)

    const switchMenuButtons = screen.getAllByRole('button', { name: '' })
    fireEvent.pointerDown(switchMenuButtons[0])
    const switchModeTrigger = screen.getByText('Chế độ:').closest('[role="menuitem"]')!
    fireEvent.keyDown(switchModeTrigger, { key: 'ArrowRight' })

    const switchWriteItem = await screen.findByText('↑ Ghi')
    const switchTwoWayItem = await screen.findByText('⇄ 2 chiều')
    expect(switchWriteItem.closest('[role="menuitem"]')).not.toHaveAttribute('aria-disabled', 'true')
    expect(switchTwoWayItem.closest('[role="menuitem"]')).not.toHaveAttribute('aria-disabled', 'true')
  })
})
