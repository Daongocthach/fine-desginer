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

const headingNames = (level: 3 | 4) =>
  screen.queryAllByRole('heading', { level }).map((heading) => heading.textContent?.replace(/\d+.*$/, '').trim())
/** Main groups (collapsible). */
const groupNames = () => headingNames(3).filter((title) => title !== 'Nâng cao')
/** Titled blocks inside the open groups. */
const blockNames = () => headingNames(4)

const ALL_GROUPS = ['Nội dung', 'Bố cục', 'Kiểu dáng', 'Hiệu ứng và nâng cao']
/** TEXT has only a basic and a collapsed advanced group. */
const TEXT_GROUPS = ['Nội dung', 'Kiểu chữ', 'Căn chỉnh & đoạn văn', 'Kích thước & vị trí']

describe('WidgetPropertyPanel — Design', () => {
  it('organizes TEXT into four visible sections and collapsed Advanced without font selection', () => {
    renderPanel('design')
    expect(groupNames()).toEqual(TEXT_GROUPS)
    expect(blockNames()).toEqual([])
    expect(screen.getByRole('button', { name: 'Nâng cao' })).toHaveAttribute('aria-expanded', 'false')
    for (const label of ['Cỡ chữ', 'Cao dòng', 'Giãn chữ', 'Tràn dòng', 'X', 'Y']) {
      expect(screen.getByLabelText(label)).toBeInTheDocument()
    }
    expect(screen.queryByLabelText('Phông chữ')).not.toBeInTheDocument()
    expect(screen.queryByText('Nguồn nội dung')).not.toBeInTheDocument()
    expect(screen.queryByText('Kiểu có sẵn')).not.toBeInTheDocument()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Lớp/)).not.toBeInTheDocument()
    expect(screen.queryByText('binding-panel')).not.toBeInTheDocument()
  })

  it('uses existing property patches for bold and both alignment axes', () => {
    const { onConfigChange } = renderPanel('design')
    fireEvent.click(screen.getByRole('button', { name: 'Chữ in đậm' }))
    expect(onConfigChange).toHaveBeenLastCalledWith({ fontWeight: 700 })
    fireEvent.click(screen.getByRole('radio', { name: 'Căn trái' }))
    expect(onConfigChange).toHaveBeenLastCalledWith({ align: 'left' })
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
    const advanced = document.querySelector('[data-inspector-section="design.position.advanced"]') as HTMLElement
    fireEvent.click(within(advanced).getByRole('button', { name: 'Nâng cao' }))
    fireEvent.click(screen.getByRole('button', { name: 'Lật ngang' }))
    expect(onConfigChange).toHaveBeenCalledWith({ flipX: true })
    expect(onChange).not.toHaveBeenCalledWith(expect.objectContaining({ rotation: expect.anything() }))
    fireEvent.click(screen.getByRole('button', { name: 'Căn phải' }))
    // Outside a designer store the screen falls back to 1920 px wide.
    expect(onChange).toHaveBeenLastCalledWith({ x: 1920 - 100, y: expect.any(Number) })
  })

  it('reveals optional style controls only when Advanced is opened', () => {
    renderPanel('design', makeWidget({ type: 'BUTTON', config: { text: 'Go' } }))
    const style = document.querySelector('[data-inspector-section="design.styleGroup"]') as HTMLElement
    expect(within(style).queryByText('Kiểu có sẵn')).not.toBeInTheDocument()
    expect(within(style).queryByText('Viền')).not.toBeInTheDocument()
    const advanced = document.querySelector('[data-inspector-section="design.style.advanced"]') as HTMLElement
    fireEvent.click(within(advanced).getByRole('button', { name: 'Nâng cao' }))
    expect(within(style).getByText('Kiểu có sẵn')).toBeInTheDocument()
    expect(within(style).getByRole('heading', { name: 'Viền' })).toBeInTheDocument()
    fireEvent.click(within(advanced).getByRole('button', { name: 'Nâng cao' }))
    expect(within(style).queryByText('Viền')).not.toBeInTheDocument()
  })

  it('edits the content of TEXT widgets with the text template field', () => {
    renderPanel('design')
    expect(screen.getByText('text-template-field:w')).toBeInTheDocument()
    expect(screen.queryByDisplayValue('Hello')).not.toBeInTheDocument()
  })

  it('keeps the click action in Design and the disabled option under Advanced for buttons', () => {
    const { onChange, onConfigChange } = renderPanel('design', makeWidget({ type: 'BUTTON', config: { text: 'Go' } }))
    expect(groupNames()).toEqual(ALL_GROUPS)
    expect(blockNames()).toEqual(['Hành động', 'Vị trí', 'Kích thước', 'Kiểu chữ', 'Giao diện', 'Tô màu'])
    fireEvent.click(screen.getByRole('button', { name: 'actions-panel' }))
    expect(onChange).toHaveBeenCalledWith({ actions: [{ event: 'click', action: 'close-popup' }] })
    expect(screen.queryByRole('switch', { name: 'Vô hiệu hóa' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Hiệu ứng và nâng cao' }))
    expect(blockNames()).toContain('Nâng cao')
    fireEvent.click(screen.getByRole('switch', { name: 'Vô hiệu hóa' }))
    expect(onConfigChange).toHaveBeenCalledWith({ disabled: true })
  })

  it('collapses Effects & advanced by default and marks it when it holds settings', () => {
    renderPanel('design', makeWidget({ type: 'BUTTON', config: { text: 'Go' } }))
    const effects = screen.getByRole('button', { name: 'Hiệu ứng và nâng cao' })
    expect(effects).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Đã có cấu hình')).not.toBeInTheDocument()
  })

  it('shows a configured marker on the collapsed Effects & advanced group', () => {
    renderPanel('design', makeWidget({ type: 'BUTTON', config: { text: 'Go', shadowSize: 'md' } }))
    const effects = screen.getByRole('button', { name: /Hiệu ứng và nâng cao/ })
    expect(effects).toHaveAttribute('aria-expanded', 'false')
    expect(within(effects).getByText('Đã có cấu hình')).toBeInTheDocument()
  })

  it('marks the collapsed advanced group of a TEXT widget only when its frame is styled', () => {
    renderPanel('design', makeWidget({ config: { text: 'Hi', background: 'transparent' } }))
    expect(screen.queryByText('Đã có cấu hình')).not.toBeInTheDocument()
  })

  it('keeps TEXT advanced settings accessible without a status marker', () => {
    renderPanel('design', makeWidget({ config: { text: 'Hi', background: '#FF0000' } }))
    const advanced = screen.getByRole('button', { name: 'Nâng cao' })
    expect(within(advanced).queryByText('Đã có cấu hình')).not.toBeInTheDocument()
    fireEvent.click(advanced)
    expect(screen.getByLabelText('Màu nền')).toBeInTheDocument()
  })

  it('keeps the main groups open and advanced details collapsed', () => {
    renderPanel('design', makeWidget({ type: 'BUTTON', config: { text: 'Go' } }))
    expect(groupNames()).toEqual(ALL_GROUPS)
    const disclosureButtons = screen
      .getAllByRole('button')
      .filter((button) => button.hasAttribute('aria-expanded') && button.closest('h3'))
    expect(
      disclosureButtons.filter((button) => button.textContent !== 'Nâng cao').map((button) => button.textContent),
    ).toEqual(['Hiệu ứng và nâng cao'])
    expect(screen.getByRole('button', { name: /Hiệu ứng và nâng cao/ })).toHaveAttribute('aria-expanded', 'false')
  })

  it('shows only the sections a widget uses', () => {
    renderPanel('design', makeWidget({ type: 'PANEL', config: {} }))
    expect(groupNames()).toEqual(ALL_GROUPS)
    expect(blockNames()).toEqual(['Vị trí', 'Bố cục tự động', 'Giao diện', 'Tô màu'])
  })

  it('shows modern Figma container sections for GROUP widgets', () => {
    renderPanel('design', makeWidget({ type: 'GROUP', config: {} }))
    expect(groupNames()).toEqual(['Bố cục', 'Kiểu dáng', 'Hiệu ứng và nâng cao'])
    expect(blockNames()).toEqual(['Vị trí', 'Bố cục tự động', 'Giao diện', 'Tô màu'])
  })

  it('puts the image source first for IMAGE widgets', () => {
    renderPanel('design', makeWidget({ type: 'IMAGE', config: {} }))
    expect(groupNames()).toEqual(ALL_GROUPS)
    expect(blockNames()[0]).toBe('Hình ảnh')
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

  it('renders only the table editor entry, layout and appearance of a table in Design', () => {
    renderPanel('design', makeWidget({ type: 'TAG_TABLE', config: {} }))
    expect(screen.getByText('tag-table-editor')).toBeInTheDocument()
    expect(groupNames()).toEqual(ALL_GROUPS)
    expect(blockNames()).toEqual(['Vị trí', 'Kích thước', 'Giao diện', 'Tô màu'])
  })

  it('renders identical property sections for RADIO and CHECKBOX widgets', () => {
    const radio = renderPanel('design', makeWidget({ type: 'RADIO', config: { label: 'Radio 1' } }))
    expect(groupNames()).toEqual(ALL_GROUPS)
    const radioSections = blockNames()
    expect(radioSections).toEqual(['Tùy chọn', 'Dữ liệu', 'Vị trí', 'Kích thước', 'Giao diện'])

    fireEvent.click(
      within(document.querySelector('[data-inspector-section="design.style.advanced"]') as HTMLElement).getByRole(
        'button',
        { name: 'Nâng cao' },
      ),
    )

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

    // Test deleting text (clearing label)
    fireEvent.change(screen.getByLabelText('Nhãn'), { target: { value: '' } })
    expect(radio.onConfigChange).toHaveBeenCalledWith({ label: '' })
  })

  it('renders identical property sections for CHECKBOX widgets', () => {
    const checkbox = renderPanel('design', makeWidget({ type: 'CHECKBOX', config: { label: 'Check 1' } }))
    expect(groupNames()).toEqual(ALL_GROUPS)
    const checkboxSections = blockNames()

    expect(checkboxSections).toEqual(['Tùy chọn', 'Dữ liệu', 'Vị trí', 'Kích thước', 'Giao diện'])

    fireEvent.click(
      within(document.querySelector('[data-inspector-section="design.style.advanced"]') as HTMLElement).getByRole(
        'button',
        { name: 'Nâng cao' },
      ),
    )
    expect(screen.getByLabelText('Nhãn')).toHaveValue('Check 1')
    expect(screen.getByLabelText('Kích cỡ')).toBeInTheDocument()
    expect(screen.getByLabelText('Màu chọn')).toBeInTheDocument()
    expect(screen.getByLabelText('Màu chưa chọn')).toBeInTheDocument()
    expect(screen.getByLabelText('Màu dấu tích')).toBeInTheDocument()
    expect(screen.getByLabelText('Màu nhãn')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Kích cỡ'), { target: { value: '28' } })
    expect(checkbox.onConfigChange).toHaveBeenCalledWith({ boxSize: 28, size: 28 })

    // Test deleting text (clearing label)
    fireEvent.change(screen.getByLabelText('Nhãn'), { target: { value: '' } })
    expect(checkbox.onConfigChange).toHaveBeenCalledWith({ label: '' })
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

  it('shows the events section directly', () => {
    const { onChange } = renderPanel('operation', makeWidget(), 'p1')
    expect(screen.getByRole('heading', { name: 'Sự kiện' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'actions-panel' }))
    expect(onChange).toHaveBeenCalledWith({ actions: [{ event: 'click', action: 'close-popup' }] })
  })

  it('does not repeat the click action of buttons in Data', () => {
    renderPanel('operation', makeWidget({ type: 'BUTTON', config: { text: 'Go' } }))
    expect(screen.queryByRole('heading', { name: 'Sự kiện' })).not.toBeInTheDocument()
  })

  it('keeps behaviour options of popups under Events & actions', () => {
    const { onConfigChange } = renderPanel('operation', makeWidget({ type: 'POPUP', config: {} }))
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
    const { onConfigChange } = renderPanel(
      'design',
      makeWidget({ type: 'INPUT', config: { inputType: 'number', max: 100 } }),
    )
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

  it('switches an input between text and number entry, numeric settings only for number', () => {
    const { onConfigChange } = renderPanel(
      'design',
      makeWidget({ type: 'INPUT', config: { inputType: 'text', value: '12' } }),
    )
    expect(screen.queryByLabelText('Tối thiểu (Min)')).toBeNull()
    expect(screen.queryByLabelText('Bước')).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Số' }))
    expect(onConfigChange).toHaveBeenCalledWith({ inputType: 'number', value: 12 })
  })

  it('edits the image states of an image', () => {
    const { onConfigChange } = renderPanel(
      'design',
      makeWidget({ type: 'IMAGE', config: { states: [{ value: 'on', src: '/on.png' }] } }),
    )
    expect(screen.getByLabelText('URL ảnh của trạng thái 1')).toHaveValue('/on.png')
    fireEvent.change(screen.getByLabelText('URL ảnh của trạng thái 1'), { target: { value: '/run.png' } })
    expect(onConfigChange).toHaveBeenCalledWith({ states: [{ value: 'on', src: '/run.png' }] })
    fireEvent.click(screen.getByRole('button', { name: 'Thêm trạng thái' }))
    expect(onConfigChange).toHaveBeenCalledWith({
      states: [
        { value: 'on', src: '/on.png' },
        { value: '1', src: '' },
      ],
    })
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
