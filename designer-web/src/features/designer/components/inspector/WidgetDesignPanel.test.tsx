import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { renderWithProviders } from '@/test/render'
import { WidgetDesignPanel } from './WidgetDesignPanel'

vi.mock('@/features/projects/hooks', () => ({ useProject: () => ({ data: undefined }) }))
vi.mock('@/features/database-connections/hooks', () => ({
  useDatabaseConnections: () => ({ data: { items: [] }, isLoading: false }),
  useExecuteDatabaseQuery: () => ({ mutate: vi.fn(), isPending: false }),
}))

function renderChild(type: string, autoLayout: boolean, projectId: string | undefined = 'p1') {
  const parent: DesignerWidget = {
    id: 'parent',
    type: 'GROUP',
    x: 100,
    y: 80,
    width: 500,
    height: 300,
    rotation: 0,
    zIndex: 0,
    config: autoLayout ? { autoLayout: { mode: 'flex' } } : {},
  }
  const widget: DesignerWidget = {
    id: 'child',
    parentWidgetId: parent.id,
    type,
    x: 120,
    y: 100,
    width: 200,
    height: 100,
    rotation: 0,
    zIndex: 1,
    config: {},
  }
  const onChange = vi.fn()
  renderWithProviders(
    <WidgetDesignPanel
      widget={widget}
      widgets={[parent, widget]}
      projectId={projectId}
      onChange={onChange}
      onConfigChange={vi.fn()}
    />,
  )
  return onChange
}

const geometry = () => within(screen.getByRole('region', { name: 'Kích thước & vị trí' }))

describe('WidgetDesignPanel geometry wiring', () => {
  it.each(['DATA_TABLE', 'MODEL_3D'])('%s uses the real parent bounds for alignment', (type) => {
    const onChange = renderChild(type, false)
    expect(geometry().getByLabelText('X')).not.toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Nâng cao' }))
    fireEvent.click(screen.getByRole('button', { name: 'Căn phải' }))
    expect(onChange).toHaveBeenLastCalledWith({ x: 400, y: 100 })
    expect(geometry().getAllByLabelText('X')).toHaveLength(1)
  })

  it.each(['DATA_TABLE', 'MODEL_3D'])('%s cannot move a child managed by parent auto layout', (type) => {
    const onChange = renderChild(type, true)
    expect(geometry().getByLabelText('X')).toBeDisabled()
    expect(geometry().getByLabelText('Y')).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Nâng cao' }))
    const align = screen.getByRole('button', { name: 'Căn phải' })
    expect(align).toBeDisabled()
    fireEvent.click(align)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('keeps DataTable geometry and Advanced available without a project', () => {
    renderChild('DATA_TABLE', true, '')
    expect(geometry().getByLabelText('X')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Nâng cao' })).toHaveAttribute('aria-expanded', 'false')
  })
})
