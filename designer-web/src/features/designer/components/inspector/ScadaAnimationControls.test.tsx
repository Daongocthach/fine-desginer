import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import { WidgetDesignPanel } from './WidgetDesignPanel'

vi.mock('@/features/tags/hooks', () => ({
  useProjectTags: () => ({ data: [], isLoading: false }),
  useProjectTagSummary: () => ({ data: undefined }),
}))

const pump = (config: WidgetConfig): DesignerWidget => ({
  id: 'p1',
  type: 'ICON',
  x: 0,
  y: 0,
  width: 120,
  height: 120,
  rotation: 0,
  zIndex: 0,
  config: { iconSet: 'scada', symbol: 'centrifugal-pump', ...config },
})

function renderPanel(widget: DesignerWidget) {
  const onConfigChange = vi.fn<(patch: WidgetConfig) => void>()
  renderWithProviders(
    <WidgetDesignPanel
      widget={widget}
      widgets={[widget]}
      projectId="p"
      onChange={vi.fn()}
      onConfigChange={onConfigChange}
    />,
  )
  return onConfigChange
}

describe('SCADA symbol animation controls', () => {
  it('starts off and turns the animation on without any tag', () => {
    const onConfigChange = renderPanel(pump({}))
    expect(screen.queryByText('Hiệu ứng')).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Luôn chạy' }))
    expect(onConfigChange).toHaveBeenCalledWith({ animMode: 'auto' })
  })

  it('shows the effect, its area and the condition builder', () => {
    renderPanel(pump({ animMode: 'condition', iconStatusEnabled: true }))
    expect(screen.getByText('Chọn tag…')).toBeInTheDocument()
    expect(screen.getByText(/chạy theo trạng thái thiết bị/)).toBeInTheDocument()
    expect(screen.getByText('Đường kính')).toBeInTheDocument()
  })
})
