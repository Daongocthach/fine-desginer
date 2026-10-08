import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, within } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget, WidgetAction } from '@/features/widgets/types'
import { WidgetPropertyPanel } from './WidgetPropertyPanel'

vi.mock('@/features/projects/hooks', () => ({
  useProjectTranslations: () => ({
    data: [
      {
        id: 't1',
        widgetId: 'w',
        property: 'config.text',
        value: 'Hello',
        language: { displayName: 'English', isDefault: true },
      },
    ],
    isLoading: false,
    error: null,
  }),
  useProjectLanguages: () => ({ data: [], isLoading: false, error: null }),
}))
vi.mock('@/features/runtime/hooks/useRuntimeAdmin', () => ({
  useRuntimeRoles: () => ({ data: [{ id: 'r1' }, { id: 'r2' }], isLoading: false, isError: false }),
}))
vi.mock('@/features/tags/hooks', () => ({
  useProjectTags: () => ({ data: [], isLoading: false, error: null, refetch: vi.fn() }),
}))
vi.mock('./AutoLayoutSection', () => ({ AutoLayoutSection: () => null }))
vi.mock('./text-template/TextTemplateField', () => ({
  TextTemplateField: ({ widget }: { widget: DesignerWidget }) => <div>text-template-field:{widget.id}</div>,
}))
vi.mock('./DataBindingPanel', () => ({ DataBindingPanel: () => <div>binding-panel</div> }))
vi.mock('./TagTableEditor', () => ({ TagTableEditor: () => <div>tag-table-editor</div> }))
vi.mock('./WidgetAccessSection', () => ({ WidgetAccessSection: () => <div>access-panel</div> }))
vi.mock('./WidgetActionsPanel', () => ({
  WidgetActionsPanel: ({ onChange }: { onChange: (actions: WidgetAction[]) => void }) => (
    <button type="button" onClick={() => onChange([{ event: 'click', action: 'close-popup' }])}>
      actions-panel
    </button>
  ),
}))
vi.mock('@/features/project-code/components/WidgetCodePanel', () => ({
  WidgetCodePanel: () => <div>code-panel</div>,
}))

function makeWidget(overrides: Partial<DesignerWidget> = {}): DesignerWidget {
  return {
    id: 'w',
    name: 'Text_1',
    type: 'TEXT',
    x: 0,
    y: 0,
    width: 100,
    height: 30,
    rotation: 0,
    zIndex: 0,
    visible: true,
    locked: false,
    config: { text: 'Hello' },
    ...overrides,
  } as DesignerWidget
}

function renderPanel(tab: 'design' | 'operation', widget = makeWidget(), projectId?: string) {
  const onChange = vi.fn()
  const onConfigChange = vi.fn()
  renderWithProviders(
    <WidgetPropertyPanel
      tab={tab}
      widget={widget}
      widgets={[widget]}
      projectId={projectId}
      onChange={onChange}
      onConfigChange={onConfigChange}
      onDelete={() => {}}
    />,
  )
  return { onChange, onConfigChange }
}

const groupNames = () =>
  screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent?.replace(/\d+.*$/, '').trim())

describe('WidgetPropertyPanel — Design', () => {
  it('orders Position, Dimensions, Appearance, Typography, frame sections and Content for TEXT widgets', () => {
    renderPanel('design')
    expect(groupNames()).toEqual([
      'Vị trí',
      'Kích thước',
      'Giao diện',
      'Kiểu chữ',
      'Tô màu',
      'Viền',
      'Hiệu ứng',
      'Nội dung',
    ])
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Lớp/)).not.toBeInTheDocument()
    expect(screen.queryByText('binding-panel')).not.toBeInTheDocument()
  })

  it('sends geometry edits through onChange and content edits through onConfigChange', () => {
    const { onChange, onConfigChange } = renderPanel(
      'design',
      makeWidget({ type: 'BUTTON', config: { text: 'Hello' } }),
    )
    fireEvent.change(screen.getByLabelText('X'), { target: { value: '25' } })
    expect(onChange).toHaveBeenCalledWith({ x: 25 })
    fireEvent.change(screen.getByDisplayValue('Hello'), { target: { value: 'Bye' } })
    expect(onConfigChange).toHaveBeenCalledWith({ text: 'Bye' })
  })

  it('flips with a real mirror and aligns within the screen size', () => {
    const { onChange, onConfigChange } = renderPanel('design', makeWidget({ type: 'BUTTON', config: { text: 'Go' } }))
    fireEvent.click(screen.getByRole('button', { name: 'Lật ngang' }))
    expect(onConfigChange).toHaveBeenCalledWith({ flipX: true })
    expect(onChange).not.toHaveBeenCalledWith(expect.objectContaining({ rotation: expect.anything() }))
    fireEvent.click(screen.getByRole('button', { name: 'Căn phải' }))
    // Outside a designer store the screen falls back to 1920 px wide.
    expect(onChange).toHaveBeenLastCalledWith({ x: 1920 - 100, y: expect.any(Number) })
  })

  it('edits the content of TEXT widgets with the text template field', () => {
    renderPanel('design')
    expect(screen.getByText('text-template-field:w')).toBeInTheDocument()
    expect(screen.queryByDisplayValue('Hello')).not.toBeInTheDocument()
  })

  it('keeps the click action in Design and the disabled option under Advanced for buttons', () => {
    const { onChange, onConfigChange } = renderPanel('design', makeWidget({ type: 'BUTTON', config: { text: 'Go' } }))
    expect(groupNames()).toEqual([
      'Vị trí',
      'Kích thước',
      'Nội dung',
      'Kiểu chữ',
      'Giao diện',
      'Hành động',
      'Hiệu ứng',
      'Nâng cao',
    ])
    fireEvent.click(screen.getByRole('button', { name: 'actions-panel' }))
    expect(onChange).toHaveBeenCalledWith({ actions: [{ event: 'click', action: 'close-popup' }] })
    expect(screen.queryByRole('switch', { name: 'Vô hiệu hóa' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Nâng cao' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Vô hiệu hóa' }))
    expect(onConfigChange).toHaveBeenCalledWith({ disabled: true })
  })

  it('shows only the sections a widget uses', () => {
    renderPanel('design', makeWidget({ type: 'PANEL', config: {} }))
    expect(groupNames()).toEqual(['Vị trí', 'Bố cục tự động', 'Giao diện', 'Tô màu', 'Viền', 'Hiệu ứng', 'Nội dung'])
  })

  it('shows modern Figma container sections for GROUP widgets', () => {
    renderPanel('design', makeWidget({ type: 'GROUP', config: {} }))
    expect(groupNames()).toEqual(['Vị trí', 'Bố cục tự động', 'Giao diện', 'Tô màu', 'Viền', 'Hiệu ứng'])
  })

  it('edits the options of a select inline', () => {
    const { onConfigChange } = renderPanel(
      'design',
      makeWidget({ type: 'SELECT', config: { value: 'a', options: [{ label: 'A', value: 'a' }] } }),
    )
    fireEvent.change(screen.getByLabelText('Nhãn tùy chọn 1'), { target: { value: 'Auto' } })
    expect(onConfigChange).toHaveBeenCalledWith({ options: [{ label: 'Auto', value: 'a' }] })
    fireEvent.click(screen.getByRole('button', { name: /Thêm tùy chọn/ }))
    expect(onConfigChange).toHaveBeenLastCalledWith({
      options: [
        { label: 'A', value: 'a' },
        { label: 'Tùy chọn 2', value: 'option2' },
      ],
    })
  })

  it('renders the column and row editor of a table in Design', () => {
    renderPanel('design', makeWidget({ type: 'TAG_TABLE', config: {} }))
    expect(screen.getByText('tag-table-editor')).toBeInTheDocument()
    expect(groupNames()).toEqual([
      'Vị trí',
      'Kích thước',
      'Bảng',
      'Cột và hàng',
      'Ô và đường kẻ',
      'Giao diện',
      'Hiệu ứng',
    ])
  })

  it('renders identical property sections for RADIO and CHECKBOX widgets', () => {
    const radio = renderPanel('design', makeWidget({ type: 'RADIO', config: { label: 'Radio 1' } }))
    const radioSections = groupNames()
    expect(radioSections).toEqual(['Vị trí', 'Kích thước', 'Nội dung', 'Tùy chọn', 'Dữ liệu', 'Giao diện', 'Hiệu ứng'])

    // Radio controls check
    expect(screen.getByLabelText('Nhãn')).toHaveValue('Radio 1')
    expect(screen.getByLabelText('Kích cỡ')).toBeInTheDocument()
    expect(screen.getByLabelText('Màu chọn')).toBeInTheDocument()
    expect(screen.getByLabelText('Màu chưa chọn')).toBeInTheDocument()
    expect(screen.getByLabelText('Màu dấu tích')).toBeInTheDocument()
    expect(screen.getByLabelText('Màu nhãn')).toBeInTheDocument()

    // Test editing size synchronizes boxSize and size
    fireEvent.change(screen.getByLabelText('Kích cỡ'), { target: { value: '24' } })
    expect(radio.onConfigChange).toHaveBeenCalledWith({ boxSize: 24, size: 24 })

    // Test editing active color synchronizes activeColor and checkedColor
    fireEvent.change(screen.getByLabelText('Màu chọn'), { target: { value: '#ff0000' } })
    expect(radio.onConfigChange).toHaveBeenCalledWith({ activeColor: '#ff0000', checkedColor: '#ff0000' })

    // Test editing check/dot color synchronizes checkColor and dotColor
    fireEvent.change(screen.getByLabelText('Màu dấu tích'), { target: { value: '#00ff00' } })
    expect(radio.onConfigChange).toHaveBeenCalledWith({ checkColor: '#00ff00', dotColor: '#00ff00' })
  })

  it('renders identical property sections for CHECKBOX widgets', () => {
    const checkbox = renderPanel('design', makeWidget({ type: 'CHECKBOX', config: { label: 'Check 1' } }))
    const checkboxSections = groupNames()

    expect(checkboxSections).toEqual([
      'Vị trí',
      'Kích thước',
      'Nội dung',
      'Tùy chọn',
      'Dữ liệu',
      'Giao diện',
      'Hiệu ứng',
    ])

    expect(screen.getByLabelText('Nhãn')).toHaveValue('Check 1')
    expect(screen.getByLabelText('Kích cỡ')).toBeInTheDocument()
    expect(screen.getByLabelText('Màu chọn')).toBeInTheDocument()
    expect(screen.getByLabelText('Màu chưa chọn')).toBeInTheDocument()
    expect(screen.getByLabelText('Màu dấu tích')).toBeInTheDocument()
    expect(screen.getByLabelText('Màu nhãn')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Kích cỡ'), { target: { value: '28' } })
    expect(checkbox.onConfigChange).toHaveBeenCalledWith({ boxSize: 28, size: 28 })
  })
})

describe('WidgetPropertyPanel — Operation', () => {
  it('renders variable bindings table and section controls', () => {
    renderPanel('operation', makeWidget(), 'p1')
    expect(screen.getByText('binding-panel')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Sự kiện' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Quyền truy cập' })).toBeInTheDocument()
    expect(screen.getByText('text-template-field:w')).toBeInTheDocument()
  })

  it('has no local language select (the design language is chosen on the canvas)', () => {
    renderPanel('operation', makeWidget(), 'p1')
    expect(
      (screen as unknown as { queryByHeading?: (name: string) => Element | null }).queryByHeading?.('Ngôn ngữ') ??
        screen.queryByRole('heading', { name: 'Ngôn ngữ' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Tiếng Việt')).not.toBeInTheDocument()
  })

  it('does not render data binding section for TAG_TABLE in Operation', () => {
    renderPanel('operation', makeWidget({ type: 'TAG_TABLE', config: {} }), 'p1')
    expect(screen.queryByRole('heading', { name: 'Gán dữ liệu' })).not.toBeInTheDocument()
    expect(screen.queryByText('binding-panel')).not.toBeInTheDocument()
  })

  it('opens and closes events section', () => {
    const { onChange } = renderPanel('operation', makeWidget(), 'p1')
    const eventsBtn = screen.getByRole('button', { name: /Sự kiện & hành động/ })
    expect(eventsBtn).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(eventsBtn)
    expect(eventsBtn).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'actions-panel' }))
    expect(onChange).toHaveBeenCalledWith({ actions: [{ event: 'click', action: 'close-popup' }] })
  })

  it('does not repeat the click action of buttons in Data', () => {
    renderPanel('operation', makeWidget({ type: 'BUTTON', config: { text: 'Go' } }))
    expect(screen.queryByRole('button', { name: /Sự kiện & hành động/ })).not.toBeInTheDocument()
  })

  it('keeps behaviour options of popups under Events & actions', () => {
    const { onConfigChange } = renderPanel('operation', makeWidget({ type: 'POPUP', config: {} }))
    fireEvent.click(screen.getByRole('button', { name: /Sự kiện & hành động/ }))
    const behaviour = screen.getByRole('group', { name: 'Hành vi' })
    fireEvent.click(within(behaviour).getByRole('switch', { name: 'Nhấp nền tối để đóng' }))
    expect(onConfigChange).toHaveBeenCalledWith({ closeOnBackdrop: false })
  })

  it('allows toggling roles and resetting all roles', () => {
    const { onConfigChange } = renderPanel('operation', makeWidget(), 'p1')
    const allRolesBtn = screen.getByRole('button', { name: /Mọi role/ })
    fireEvent.click(allRolesBtn)
    expect(onConfigChange).toHaveBeenCalled()
  })
})

describe('WidgetPropertyPanel — write safety', () => {
  it('turns on the confirmation of a switch and edits its message', () => {
    const off = renderPanel('design', makeWidget({ type: 'SWITCH', config: {} }))
    expect(screen.queryByLabelText('Nội dung xác nhận')).toBeNull()
    fireEvent.click(screen.getByRole('switch', { name: 'Yêu cầu xác nhận' }))
    expect(off.onConfigChange).toHaveBeenCalledWith({ confirm: true })
  })

  it('edits the confirmation message when confirmation is on', () => {
    const { onConfigChange } = renderPanel('design', makeWidget({ type: 'SELECT', config: { confirm: true } }))
    const message = screen.getByLabelText('Nội dung xác nhận')
    fireEvent.change(message, { target: { value: 'Đổi chế độ?' } })
    fireEvent.blur(message)
    expect(onConfigChange).toHaveBeenCalledWith({ confirmMessage: 'Đổi chế độ?' })
  })

  it('hides the confirmation of momentary buttons', () => {
    renderPanel('design', makeWidget({ type: 'BUTTON', config: { text: 'Jog', behavior: 'momentary' } }))
    expect(screen.queryByRole('switch', { name: 'Yêu cầu xác nhận' })).toBeNull()
  })

  it('shows the confirmation of click buttons', () => {
    renderPanel('design', makeWidget({ type: 'BUTTON', config: { text: 'Start' } }))
    expect(screen.getByRole('switch', { name: 'Yêu cầu xác nhận' })).toBeInTheDocument()
  })

  it('edits optional min/max limits of a numeric input', () => {
    const { onConfigChange } = renderPanel('design', makeWidget({ type: 'NUMERIC_INPUT', config: { max: 100 } }))
    const min = screen.getByLabelText('Tối thiểu (Min)')
    const max = screen.getByLabelText('Tối đa (Max)')
    expect(min).toHaveValue('')
    expect(max).toHaveValue('100')
    fireEvent.change(min, { target: { value: '0' } })
    fireEvent.blur(min)
    expect(onConfigChange).toHaveBeenCalledWith({ min: 0 })
    fireEvent.change(max, { target: { value: '' } })
    fireEvent.blur(max)
    expect(onConfigChange).toHaveBeenCalledWith({ max: undefined })
    expect(screen.getByLabelText('Bước')).toBeInTheDocument()
  })

  it('shows step and confirmation for legacy writing controls', () => {
    const slider = renderPanel('design', makeWidget({ type: 'SLIDER', config: { value: 10 } }))
    expect(screen.getByLabelText('Bước')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('switch', { name: 'Yêu cầu xác nhận' }))
    expect(slider.onConfigChange).toHaveBeenCalledWith({ confirm: true })
  })

  it('shows confirmation without step for toggle buttons', () => {
    renderPanel('design', makeWidget({ type: 'TOGGLE_BUTTON', config: { confirm: true } }))
    expect(screen.queryByLabelText('Bước')).toBeNull()
    expect(screen.getByLabelText('Nội dung xác nhận')).toBeInTheDocument()
  })
})
