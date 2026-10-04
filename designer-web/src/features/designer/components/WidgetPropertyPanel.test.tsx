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
}))
vi.mock('@/features/runtime/hooks/useRuntimeAdmin', () => ({
  useRuntimeRoles: () => ({ data: [{ id: 'r1' }, { id: 'r2' }], isLoading: false, isError: false }),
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

const expandedGroups = () => screen.getAllByRole('button', { expanded: true })
const groupNames = () =>
  screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent?.replace(/\d+.*$/, '').trim())

describe('WidgetPropertyPanel — Design', () => {
  it('orders Layout, Content, Appearance and has no nested tab bar or zIndex field', () => {
    renderPanel('design')
    expect(groupNames()).toEqual(['Bố cục', 'Nội dung', 'Kiểu chữ', 'Giao diện'])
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

  it('edits the content of TEXT widgets with the text template field', () => {
    renderPanel('design')
    expect(screen.getByText('text-template-field:w')).toBeInTheDocument()
    expect(screen.queryByDisplayValue('Hello')).not.toBeInTheDocument()
  })

  it('moves the disabled option of buttons out of Design', () => {
    renderPanel('design', makeWidget({ type: 'BUTTON', config: { text: 'Go' } }))
    expect(screen.queryByRole('switch', { name: 'Vô hiệu hóa' })).not.toBeInTheDocument()
  })

  it('toggles lock from the shared header', () => {
    const { onChange } = renderPanel('design')
    fireEvent.click(screen.getByRole('button', { name: 'Khóa widget' }))
    expect(onChange).toHaveBeenCalledWith({ locked: true })
  })
})

describe('WidgetPropertyPanel — Operation', () => {
  it('opens Data by default and keeps the other groups collapsed', () => {
    renderPanel('operation', makeWidget(), 'p1')
    // The collapsed access group summarises the real configuration (no restriction: every role).
    expect(groupNames()).toEqual([
      'Gán biến',
      'Bản dịch',
      'Sự kiện & hành động',
      'Quyền truy cậpMọi role',
      'Mã tùy chỉnh',
    ])
    expect(expandedGroups()).toHaveLength(1)
    expect(screen.getByText('text-template-field:w')).toBeInTheDocument()
    expect(screen.queryByText('actions-panel')).not.toBeInTheDocument()
    expect(screen.queryByText('code-panel')).not.toBeInTheDocument()
    expect(screen.queryByText('access-panel')).not.toBeInTheDocument()
    // Header (name, delete) is shared with Design.
    expect(screen.getByRole('button', { name: 'Xóa widget' })).toBeInTheDocument()
  })

  it('keeps translations in a collapsed block in Operation', () => {
    renderPanel('operation', makeWidget(), 'p1')
    const toggle = screen.getByRole('button', { name: /Bản dịch/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggle)
    expect(screen.getByText('English')).toBeInTheDocument()
  })

  it('shows counts, the access summary and the code indicator on collapsed groups', () => {
    renderPanel(
      'operation',
      makeWidget({
        type: 'GAUGE',
        bindings: [
          { tagId: 'a', property: 'value' },
          { tagId: 'b', property: 'color' },
        ],
        actions: [{ event: 'click', action: 'close-popup' }],
        config: { access: { allowedRoleIds: ['r1'] }, scriptAssetId: 's1' },
      }),
      'p1',
    )
    expect(screen.getByRole('button', { name: /Gán biến.*2 liên kết dữ liệu/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Sự kiện & hành động.*1 hành động/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Quyền truy cập.*1\/2 role/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Mã tùy chỉnh.*Đã gắn mã/ })).toBeInTheDocument()
  })

  it('reaches actions, access and code through their groups', () => {
    const { onChange } = renderPanel('operation', makeWidget(), 'p1')
    fireEvent.click(screen.getByRole('button', { name: /Sự kiện & hành động/ }))
    fireEvent.click(screen.getByRole('button', { name: 'actions-panel' }))
    expect(onChange).toHaveBeenCalledWith({ actions: [{ event: 'click', action: 'close-popup' }] })
    fireEvent.click(screen.getByRole('button', { name: /Quyền truy cập/ }))
    expect(screen.getByText('access-panel')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Mã tùy chỉnh/ }))
    expect(screen.getByText('code-panel')).toBeInTheDocument()
  })

  it('hides access without a project and shows the tag table editor for TAG_TABLE', () => {
    renderPanel('operation', makeWidget({ type: 'TAG_TABLE', config: {} }))
    expect(screen.queryByRole('button', { name: /Quyền truy cập/ })).not.toBeInTheDocument()
    expect(screen.getByText('tag-table-editor')).toBeInTheDocument()
  })

  it('puts behaviour options of buttons under Events & actions with the same config key', () => {
    const { onConfigChange } = renderPanel('operation', makeWidget({ type: 'BUTTON', config: { text: 'Go' } }))
    fireEvent.click(screen.getByRole('button', { name: /Sự kiện & hành động/ }))
    const behaviour = screen.getByRole('group', { name: 'Hành vi' })
    fireEvent.click(within(behaviour).getByRole('switch', { name: 'Vô hiệu hóa' }))
    expect(onConfigChange).toHaveBeenCalledWith({ disabled: true })
  })
})
