import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '@/features/widgets/types'
import { WidgetPropertyPanel } from './WidgetPropertyPanel'

vi.mock('@/features/projects/hooks', () => ({
  useProjectTranslations: () => ({ data: [], isLoading: false, error: null }),
}))
vi.mock('./AutoLayoutSection', () => ({ AutoLayoutSection: () => null }))
vi.mock('./DataBindingPanel', () => ({ DataBindingPanel: () => <div>binding-panel</div> }))
vi.mock('./WidgetActionsPanel', () => ({ WidgetActionsPanel: () => <div>actions-panel</div> }))
vi.mock('@/features/project-code/components/WidgetCodePanel', () => ({
  WidgetCodePanel: () => <div>code-panel</div>,
}))

const widget = {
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
} as unknown as DesignerWidget

function renderPanel(onChange = vi.fn()) {
  renderWithProviders(
    <WidgetPropertyPanel
      widget={widget}
      widgets={[widget]}
      onChange={onChange}
      onConfigChange={() => {}}
      onDelete={() => {}}
    />,
  )
  return onChange
}

describe('WidgetPropertyPanel', () => {
  it('puts the text input first and hides read-only fields', () => {
    renderPanel()
    const inputs = screen.getAllByRole('textbox')
    expect(inputs[0]).toHaveValue('Hello')
    expect(screen.queryByDisplayValue('Text_1')).not.toBeInTheDocument()
    expect(screen.queryByText('binding-panel')).not.toBeInTheDocument()
  })

  it('toggles lock with an icon button', () => {
    const onChange = renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Khóa widget' }))
    expect(onChange).toHaveBeenCalledWith({ locked: true })
  })

  it('moves binding, actions and code into their own tabs', () => {
    renderPanel()
    fireEvent.click(screen.getByRole('tab', { name: /Dữ liệu/ }))
    expect(screen.getByText('binding-panel')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: /Hành động/ }))
    expect(screen.getByText('actions-panel')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: /Code/ }))
    expect(screen.getByText('code-panel')).toBeInTheDocument()
  })
})
