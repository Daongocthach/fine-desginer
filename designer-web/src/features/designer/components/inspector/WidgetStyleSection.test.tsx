import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import { ProjectDesignProvider } from '@/features/widgets/components/ProjectDesignProvider'
import type { DesignerWidget } from '@/features/widgets/types'
import { WidgetStyleSection } from './WidgetStyleSection'

const style = { id: 's1', name: 'Primary', type: 'BUTTON', config: { background: '#2563eb', radius: 12 } }
const button = (config: Record<string, unknown>): DesignerWidget => ({
  id: 'b1',
  type: 'BUTTON',
  name: 'B',
  x: 0,
  y: 0,
  width: 100,
  height: 40,
  rotation: 0,
  zIndex: 0,
  config,
})

function renderSection(config: Record<string, unknown>) {
  const onConfigChange = vi.fn()
  renderWithProviders(
    <ProjectDesignProvider project={{ widgetStyles: [style] }}>
      <WidgetStyleSection widget={button(config)} projectId="p1" onConfigChange={onConfigChange} />
    </ProjectDesignProvider>,
  )
  return onConfigChange
}

describe('WidgetStyleSection', () => {
  it('counts overrides, resets them and detaches keeping the look', async () => {
    const onConfigChange = renderSection({ styleId: 's1', background: '#ff0000', text: 'Go' })
    expect(screen.getByText('1 thuộc tính khác style.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Đặt lại/ }))
    expect(onConfigChange).toHaveBeenLastCalledWith({ background: undefined })
    await userEvent.click(screen.getByRole('button', { name: /Tách style/ }))
    expect(onConfigChange).toHaveBeenLastCalledWith({ background: '#ff0000', radius: 12, styleId: undefined })
  })

  it('tells when the widget’s style was deleted', () => {
    renderSection({ styleId: 'gone' })
    expect(screen.getByText(/Style của widget đã bị xóa/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Tạo style/ })).toBeInTheDocument()
  })
})
