import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '@/features/widgets/types'
import { WidgetOperationPanel } from './WidgetOperationPanel'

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
