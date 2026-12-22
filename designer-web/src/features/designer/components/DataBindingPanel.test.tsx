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

describe('DataBindingPanel', () => {
  it('lists the widget properties as slots and mounts only a page of extra bindings', () => {
    renderWithProviders(<DataBindingPanel projectId="p" widget={widget} tags={tags} onChange={() => {}} />)
    // The last binding of `value` drives it; the 999 others are listed as unused, one page at a time.
    expect(screen.getAllByRole('button', { name: 'Đổi biến của Giá trị' })[0]).toHaveTextContent('Tag_999')
    expect(screen.getAllByText(/Không dùng/)).toHaveLength(10)
    expect(screen.getByRole('button', { name: 'Xem thêm (989)' })).toBeInTheDocument()
    expect(screen.queryAllByRole('option')).toHaveLength(0)
  })

  it('removes the right unused binding', () => {
    const onChange = vi.fn()
    renderWithProviders(<DataBindingPanel projectId="p" widget={widget} tags={tags} onChange={onChange} />)
    fireEvent.click(screen.getAllByRole('button', { name: 'Bỏ gắn biến của Giá trị' })[1])
    const next = onChange.mock.calls[0][0] as { id: string }[]
    expect(next).toHaveLength(999)
    expect(next.some((binding) => binding.id === 'b0')).toBe(false)
  })

  it('shows empty slots for unbound properties and motion effects as cards', () => {
    const plain = { ...widget, type: 'TEXT', bindings: [] } as unknown as DesignerWidget
    const { unmount } = renderWithProviders(
      <DataBindingPanel projectId="p" widget={plain} tags={tags} onChange={() => {}} />,
    )
    expect(screen.getByRole('button', { name: 'Chọn biến cho Hiển thị' })).toBeInTheDocument()
    // Effects are no longer one tag slot per property.
    expect(screen.queryByRole('button', { name: 'Chọn biến cho Nhấp nháy' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Thêm hiệu ứng' })).toBeInTheDocument()
    unmount()

    const rotating = {
      ...widget,
      type: 'TEXT',
      bindings: [{ id: 'r', widgetId: 'w', tagId: 't1', property: 'rotate', bindingType: 'READ' }],
    } as unknown as DesignerWidget
    const onChange = vi.fn()
    renderWithProviders(<DataBindingPanel projectId="p" widget={rotating} tags={tags} onChange={onChange} />)
    const card = screen.getByRole('group', { name: 'Xoay theo giá trị' })
    expect(card).toHaveTextContent('Tag_1')
    // A binding saved without settings uses the tag value as is.
    expect(card).toHaveTextContent('Bằng đúng giá trị tag')
    expect(card).not.toHaveTextContent('Tag = 45 thì xoay 45°.')
    fireEvent.click(screen.getByRole('button', { name: 'Xoá hiệu ứng Xoay theo giá trị' }))
    expect(onChange).toHaveBeenCalledWith([])
  })

  it('offers write-back only for writable controls', () => {
    const textWidget = {
      id: 'w1',
      type: 'TEXT',
      bindings: [{ id: 'b1', widgetId: 'w1', tagId: 't1', property: 'color', bindingType: 'READ' }],
      config: {},
    } as unknown as DesignerWidget
    const textTags = [
      { id: 't1', projectId: 'p', name: 'TextTag', dataType: 'STRING', access: 'READ_WRITE' },
    ] as unknown as DesignerTag[]
    const { unmount } = renderWithProviders(
      <DataBindingPanel projectId="p" widget={textWidget} tags={textTags} onChange={() => {}} />,
    )
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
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
    fireEvent.click(screen.getByRole('switch', { name: 'Cho Giá trị ghi về biến' }))
    expect(onSwitchChange).toHaveBeenCalledWith([expect.objectContaining({ bindingType: 'TWO_WAY' })])
  })

  it('summarises how the value is shown', () => {
    const numeric = {
      id: 'w3',
      type: 'NUMERIC_VALUE',
      bindings: [
        { id: 'b3', widgetId: 'w3', tagId: 't1', property: 'value', transform: { decimals: 1, format: '{value} °C' } },
      ],
      config: {},
    } as unknown as DesignerWidget
    renderWithProviders(<DataBindingPanel projectId="p" widget={numeric} tags={tags} onChange={() => {}} />)
    expect(screen.getByText('1 số lẻ · … °C')).toBeInTheDocument()
  })
})
