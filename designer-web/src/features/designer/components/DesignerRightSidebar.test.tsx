import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget, WidgetAction } from '@/features/widgets/types'
import { DesignerProvider, useDesignerStoreApi, type DesignerStoreApi } from '../stores/designer.store'
import { DesignerInspector } from './DesignerInspector'
import { DesignerRightSidebar } from './DesignerRightSidebar'

vi.mock('@/features/screens/hooks', () => ({
  useUploadScreenImage: () => ({ mutateAsync: vi.fn() }),
  useUploadScreenVideo: () => ({ mutateAsync: vi.fn() }),
  useProjectScreens: () => ({ data: [], isLoading: false, error: null }),
}))
vi.mock('@/features/projects/hooks', () => ({
  useProjectTranslations: () => ({ data: [], isLoading: false, error: null }),
  useProjectLanguages: () => ({ data: [], isLoading: false, error: null }),
}))
vi.mock('@/features/runtime/hooks/useRuntimeAdmin', () => ({
  useRuntimeRoles: () => ({ data: [], isLoading: false, isError: false }),
}))
vi.mock('./AutoLayoutSection', () => ({ AutoLayoutSection: () => null }))
vi.mock('@/features/project-code/components/WidgetCodePanel', () => ({ WidgetCodePanel: () => null }))
vi.mock('./actions/ScreenEventsSection', () => ({ ScreenEventsSection: () => <p>screen events</p> }))
vi.mock('./DataBindingPanel', () => ({
  DataBindingPanel: ({ widget }: { widget: DesignerWidget }) => <p>bindings of {widget.name}</p>,
}))
vi.mock('./text-template/TextTemplateField', () => ({
  TextTemplateField: ({ widget }: { widget: DesignerWidget }) => <p>template of {widget.name}</p>,
}))
// Stands in for a panel with a draft that is committed on blur (like the write-value field).
vi.mock('./WidgetActionsPanel', () => ({
  WidgetActionsPanel: ({ onChange }: { onChange: (actions: WidgetAction[]) => void }) => (
    <input
      aria-label="draft"
      defaultValue=""
      onBlur={(event) => onChange([{ event: 'click', action: 'write-tag', config: { value: event.target.value } }])}
    />
  ),
}))

function widget(id: string, overrides: Partial<DesignerWidget> = {}): DesignerWidget {
  return {
    id,
    type: 'TEXT',
    name: id,
    x: 10,
    y: 10,
    width: 40,
    height: 20,
    rotation: 0,
    zIndex: 0,
    config: { text: id },
    ...overrides,
  }
}

function renderSidebar(
  widgets = [widget('A', { zIndex: 1 }), widget('B', { zIndex: 2 })],
  onClose: () => void = () => {},
) {
  let store!: DesignerStoreApi
  function Grab() {
    store = useDesignerStoreApi()
    return null
  }
  renderWithProviders(
    <DesignerProvider initial={{ screen: { id: 's1', name: 'Main', width: 800, height: 600 }, widgets }}>
      <Grab />
      <DesignerRightSidebar
        onClose={onClose}
        renderInspector={(tab) => (
          <DesignerInspector
            tab={tab}
            screenId="s1"
            showGrid
            gridColor="#94a3b8"
            onShowGridChange={() => {}}
            onGridColorChange={() => {}}
            onOpenCode={() => {}}
            onBulkBinding={() => {}}
            onRepeatForTags={() => {}}
            onSaveComponent={() => {}}
          />
        )}
      />
    </DesignerProvider>,
  )
  return () => store
}

const tab = (name: string) => screen.getByRole('tab', { name })

describe('DesignerRightSidebar', () => {
  it('has exactly the Design, Operation and Layers tabs and one close button', () => {
    const onClose = vi.fn()
    renderSidebar(undefined, onClose)
    expect(screen.getAllByRole('tablist')).toHaveLength(1)
    expect(screen.getAllByRole('tab').map((item) => item.textContent)).toEqual(['Thiết kế', 'Dữ liệu', 'Lớp'])
    expect(tab('Thiết kế')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Thiết kế')
    const closeBtn = screen.getByRole('button', { name: 'Đóng thanh thuộc tính' })
    expect(closeBtn).toBeInTheDocument()
    fireEvent.click(closeBtn)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('hides the Operation (Dữ liệu) tab when a TAG_TABLE widget is selected', () => {
    const getStore = renderSidebar([widget('T', { type: 'TAG_TABLE' })])
    act(() => getStore().getState().actions.select(['T']))
    expect(screen.getAllByRole('tab').map((item) => item.textContent)).toEqual(['Thiết kế', 'Lớp'])
    expect(screen.queryByRole('tab', { name: 'Dữ liệu' })).not.toBeInTheDocument()
  })

  it('moves between tabs with the arrow, Home and End keys', () => {
    renderSidebar()
    tab('Thiết kế').focus()
    fireEvent.keyDown(tab('Thiết kế'), { key: 'ArrowRight' })
    expect(tab('Dữ liệu')).toHaveAttribute('aria-selected', 'true')
    expect(tab('Dữ liệu')).toHaveFocus()
    fireEvent.keyDown(tab('Dữ liệu'), { key: 'End' })
    expect(tab('Lớp')).toHaveAttribute('aria-selected', 'true')
    fireEvent.keyDown(tab('Lớp'), { key: 'Home' })
    expect(tab('Thiết kế')).toHaveAttribute('aria-selected', 'true')
  })

  it('shows the screen without a selection and its events in Operation', () => {
    renderSidebar()
    expect(screen.getByLabelText('Tên màn hình')).toBeInTheDocument()
    expect(screen.getAllByLabelText('Màu nền')[0]).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      'Nội dung',
      'Kích thước & vị trí',
      'Tô màu',
      'Khung & hiển thị khi vận hành',
      'Lưới & Căn chỉnh',
    ])
    expect(screen.queryByLabelText('Hiện lưới')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Lưới & Căn chỉnh' }))
    expect(screen.getByLabelText('Hiện lưới')).toBeInTheDocument()
    fireEvent.click(tab('Dữ liệu'))
    expect(screen.queryByText('Chưa chọn đối tượng')).not.toBeInTheDocument()
    // Without a selection the Data tab also edits the screen's own events.
    expect(screen.getByText('screen events')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument()
  })

  it('keeps the active tab and open groups when the selection changes', () => {
    const store = renderSidebar()
    fireEvent.click(tab('Dữ liệu'))
    act(() => store().getState().actions.select(['A']))
    expect(screen.getByText('bindings of A')).toBeInTheDocument()

    act(() => store().getState().actions.select(['B']))
    expect(tab('Dữ liệu')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('bindings of B')).toBeInTheDocument()
    expect(screen.queryByText('bindings of A')).not.toBeInTheDocument()
    // Events are always shown on the Data tab (no extra click to reach the click action).
    expect(screen.getByRole('textbox', { name: 'draft' })).toBeInTheDocument()

    fireEvent.click(tab('Thiết kế'))
    fireEvent.click(screen.getByRole('button', { name: 'Nâng cao' }))
    fireEvent.click(tab('Dữ liệu'))
    act(() => store().getState().actions.select(['A']))
    fireEvent.click(tab('Thiết kế'))
    expect(screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      'Nội dung',
      'Kiểu chữ',
      'Căn chỉnh & đoạn văn',
      'Kích thước & vị trí',
      'Nâng cao',
    ])
    expect(screen.getByRole('button', { name: 'Nâng cao' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('restores each widget and tab scroll position after losing selection', () => {
    const store = renderSidebar()
    const select = (ids: string[]) => act(() => store().getState().actions.select(ids))
    const scroller = () => screen.getByRole('tabpanel').querySelector('.overflow-y-auto') as HTMLElement
    select(['A'])
    scroller().scrollTop = 240
    fireEvent.scroll(scroller())
    select([])
    select(['A'])
    expect(scroller().scrollTop).toBe(240)
    select(['B'])
    expect(scroller().scrollTop).toBe(0)
    scroller().scrollTop = 120
    fireEvent.scroll(scroller())
    select(['A'])
    expect(scroller().scrollTop).toBe(240)
    fireEvent.click(tab('Dữ liệu'))
    expect(scroller().scrollTop).toBe(0)
    scroller().scrollTop = 80
    fireEvent.scroll(scroller())
    fireEvent.click(tab('Thiết kế'))
    expect(scroller().scrollTop).toBe(240)
    fireEvent.click(tab('Dữ liệu'))
    expect(scroller().scrollTop).toBe(80)
  })

  it('keeps bulk editing in Design and asks for one widget in Operation', () => {
    const store = renderSidebar()
    act(() => store().getState().actions.select(['A', 'B']))
    expect(screen.getByRole('heading', { name: 'Đã chọn 2' })).toBeInTheDocument()
    fireEvent.click(tab('Dữ liệu'))
    expect(screen.getByText('Đang chọn 2 widget')).toBeInTheDocument()
    expect(screen.queryByText(/bindings of/)).not.toBeInTheDocument()
  })

  it('falls back to the screen when the selected widget is deleted from the ⋮ menu', async () => {
    const user = userEvent.setup()
    const store = renderSidebar()
    act(() => store().getState().actions.select(['A']))
    await user.click(screen.getByRole('button', { name: 'Tùy chọn khác' }))
    await user.click(await screen.findByRole('menuitem', { name: /Xóa widget/ }))
    expect(
      store()
        .getState()
        .widgets.map((item) => item.id),
    ).toEqual(['B'])
    expect(screen.getByLabelText('Tên màn hình')).toBeInTheDocument()
    fireEvent.click(tab('Dữ liệu'))
    expect(screen.queryByText('Chưa chọn đối tượng')).not.toBeInTheDocument()
  })

  it('shows the selection on top: renames, hides and locks the widget', () => {
    const store = renderSidebar()
    expect(screen.getByRole('heading', { name: 'Main' })).toBeInTheDocument()
    act(() => store().getState().actions.select(['A']))
    const name = screen.getByRole('textbox', { name: 'Tên widget' })
    fireEvent.change(name, { target: { value: 'Motor Start' } })
    expect(store().getState().widgets[0].name).toBe('A')
    fireEvent.keyDown(name, { key: 'Enter' })
    fireEvent.blur(name)
    expect(
      store()
        .getState()
        .widgets.find((item) => item.id === 'A')?.name,
    ).toBe('Motor Start')
    fireEvent.click(screen.getByRole('button', { name: 'Ẩn widget' }))
    fireEvent.click(screen.getByRole('button', { name: 'Khóa widget' }))
    expect(
      store()
        .getState()
        .widgets.find((item) => item.id === 'A'),
    ).toMatchObject({ visible: false, locked: true })
  })

  it('edits the selected widget through the store as one undo step', () => {
    const store = renderSidebar()
    act(() => store().getState().actions.select(['A']))
    const x = screen.getByLabelText('X')
    fireEvent.change(x, { target: { value: '15' } })
    fireEvent.change(x, { target: { value: '150' } })
    expect(
      store()
        .getState()
        .widgets.find((item) => item.id === 'A')?.x,
    ).toBe(150)
    fireEvent.blur(x)
    act(() => store().getState().actions.undo())
    expect(
      store()
        .getState()
        .widgets.find((item) => item.id === 'A')?.x,
    ).toBe(10)
  })

  it('commits a pending draft before switching tabs', async () => {
    const user = userEvent.setup()
    const store = renderSidebar()
    act(() => store().getState().actions.select(['A']))
    await user.click(tab('Dữ liệu'))
    await user.type(screen.getByRole('textbox', { name: 'draft' }), '42')
    await user.click(tab('Thiết kế'))
    expect(
      store()
        .getState()
        .widgets.find((item) => item.id === 'A')?.actions,
    ).toEqual([{ event: 'click', action: 'write-tag', config: { value: '42' } }])
  })

  it('selects from the layer tree without leaving the Layers tab', () => {
    const store = renderSidebar()
    fireEvent.click(tab('Lớp'))
    const panel = screen.getByRole('tabpanel')
    fireEvent.click(within(panel).getByRole('button', { name: 'A' }))
    expect(store().getState().selectedIds).toEqual(['A'])
    expect(tab('Lớp')).toHaveAttribute('aria-selected', 'true')
  })
})
