import { fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '@/features/widgets/types'
import { WidgetOperationPanel } from './WidgetOperationPanel'

const rolesState: {
  data: Array<{ id: string; name: string; code: string }> | undefined
  isLoading: boolean
  isError: boolean
  error: unknown
} = {
  data: [],
  isLoading: false,
  isError: false,
  error: null,
}

vi.mock('@/features/runtime/hooks/useRuntimeAdmin', () => ({
  useRuntimeRoles: () => rolesState,
}))
vi.mock('./text-template/TextTemplateField', () => ({ TextTemplateField: () => null }))
vi.mock('./DataBindingPanel', () => ({ DataBindingPanel: () => <p>binding-panel</p> }))
vi.mock('./WidgetActionsPanel', () => ({ WidgetActionsPanel: () => <p>actions-panel</p> }))
vi.mock('@/features/project-code/components/WidgetCodePanel', () => ({ WidgetCodePanel: () => <p>code-panel</p> }))

const widget: DesignerWidget = {
  id: 'w',
  name: 'Text_1',
  type: 'TEXT',
  x: 0,
  y: 0,
  width: 100,
  height: 30,
  rotation: 0,
  zIndex: 0,
  config: { text: 'Hello' },
}

function renderPanel(target = widget) {
  const onConfigChange = vi.fn()
  renderWithProviders(
    <WidgetOperationPanel
      widget={target}
      widgets={[target]}
      projectId="p1"
      onChange={vi.fn()}
      onConfigChange={onConfigChange}
    />,
  )
  return { onConfigChange }
}

describe('WidgetOperationPanel', () => {
  beforeEach(() => {
    rolesState.data = []
    rolesState.isLoading = false
    rolesState.isError = false
    rolesState.error = null
  })

  it('shows a message instead of made-up roles when the project has no runtime roles', () => {
    renderPanel()
    expect(screen.getByText('Dự án chưa có vai trò runtime.')).toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByText('Viewer')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mọi role' })).not.toBeInTheDocument()
  })

  it('shows all roles button and clears restrictions even when project has no roles', () => {
    const restrictedWidget: DesignerWidget = {
      ...widget,
      config: { ...widget.config, access: { allowedRoleIds: ['old-role-id'] } },
    }
    const { onConfigChange } = renderPanel(restrictedWidget)
    const clearBtn = screen.getByRole('button', { name: 'Mọi role' })
    expect(clearBtn).toBeInTheDocument()
    fireEvent.click(clearBtn)
    expect(onConfigChange).toHaveBeenCalledWith({ access: undefined })
  })

  it('shows error banner when roles query fails and does not show empty message', () => {
    rolesState.data = undefined
    rolesState.isLoading = false
    rolesState.isError = true
    rolesState.error = new Error('Network failure')
    renderPanel()
    const alert = screen.getByRole('alert')
    expect(alert).toBeInTheDocument()
    expect(alert).toHaveTextContent('Network failure')
    expect(screen.queryByText('Dự án chưa có vai trò runtime.')).not.toBeInTheDocument()
  })

  it('does not show the empty message while roles are loading', () => {
    rolesState.data = undefined
    rolesState.isLoading = true
    renderPanel()
    expect(screen.queryByText('Dự án chưa có vai trò runtime.')).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
  })

  it('lists the real runtime roles and unchecks them by id', () => {
    rolesState.data = [
      { id: 'role-a', name: 'Ca trưởng', code: 'LEAD' },
      { id: 'role-b', name: 'Vận hành', code: 'OP' },
    ]
    const { onConfigChange } = renderPanel()
    expect(screen.queryByText('Dự án chưa có vai trò runtime.')).not.toBeInTheDocument()
    expect(screen.getAllByRole('checkbox')).toHaveLength(2)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Vận hành' }))
    expect(onConfigChange).toHaveBeenCalledWith({ access: { allowedRoleIds: ['role-a'] } })
  })

  it('has no language select and labels the click event', () => {
    renderPanel()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Gán dữ liệu' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Sự kiện' })).toBeInTheDocument()
    expect(screen.queryByText('Khi giá trị thay đổi')).not.toBeInTheDocument()
  })

  it('shows only the code and its tags for an HTML widget', () => {
    renderPanel({ ...widget, type: 'HTML', config: { htmlSource: '<span data-tag="A"></span>' } })
    expect(screen.getByText('code-panel')).toBeInTheDocument()
    expect(screen.queryByText('binding-panel')).not.toBeInTheDocument()
    expect(screen.queryByText('actions-panel')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Sự kiện' })).not.toBeInTheDocument()
  })

  it('keeps bindings and actions an HTML widget already has', () => {
    renderPanel({
      ...widget,
      type: 'HTML',
      config: {},
      bindings: [{ property: 'visible', tagId: 't1' }],
      actions: [{ event: 'CLICK', action: 'NAVIGATE_SCREEN', target: 's1' }],
    } as DesignerWidget)
    expect(screen.getByText('binding-panel')).toBeInTheDocument()
    expect(screen.getByText('actions-panel')).toBeInTheDocument()
  })
})
