import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import { IconPickerDialog, type IconPickerSelection } from './IconPickerDialog'
import { WidgetDesignPanel } from './inspector/WidgetDesignPanel'

vi.mock('@/features/tags/hooks', () => ({
  useProjectTags: () => ({ data: [], isLoading: false }),
  useProjectTagSummary: () => ({ data: undefined }),
}))

describe('flexible pipe picker', () => {
  it('lists every shape with an animated preview and returns the chosen look', () => {
    const onSelect = vi.fn<(selection: IconPickerSelection) => void>()
    renderWithProviders(
      <IconPickerDialog
        open
        source="pipe"
        initialPipe={{ flowAnimation: 'arrows' }}
        onOpenChange={vi.fn()}
        onSelect={onSelect}
      />,
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(document.querySelectorAll('[data-pipe-shape]')).toHaveLength(11)
    fireEvent.click(screen.getByRole('button', { name: 'Tê nhánh dưới' }))
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        iconSet: 'pipe',
        shape: 'lrb',
        config: expect.objectContaining({ flowAnimation: 'arrows' }),
      }),
    )
  })
})

describe('flexible pipe inspector', () => {
  const pipe: DesignerWidget = {
    id: 'p1',
    type: 'ICON',
    x: 0,
    y: 0,
    width: 240,
    height: 32,
    rotation: 0,
    zIndex: 0,
    config: { iconSet: 'pipe', pipeShape: 'lr', flowing: true },
  }

  it('edits the flow and fits the frame to the diameter', () => {
    const onChange = vi.fn<(patch: WidgetPatch) => void>()
    const onConfigChange = vi.fn<(patch: WidgetConfig) => void>()
    renderWithProviders(
      <WidgetDesignPanel
        widget={pipe}
        widgets={[pipe]}
        projectId="p"
        onChange={onChange}
        onConfigChange={onConfigChange}
      />,
    )
    fireEvent.click(screen.getByRole('switch', { name: 'Đảo chiều' }))
    expect(onConfigChange).toHaveBeenCalledWith({ flowReverse: true })
    fireEvent.click(screen.getByRole('button', { name: 'Thu khung vừa đường kính' }))
    expect(onChange).toHaveBeenCalledWith({ height: 26 })
  })

  it('switches the run mode and shows the condition builder', () => {
    const onConfigChange = vi.fn<(patch: WidgetConfig) => void>()
    const { unmount } = renderWithProviders(
      <WidgetDesignPanel
        widget={pipe}
        widgets={[pipe]}
        projectId="p"
        onChange={vi.fn()}
        onConfigChange={onConfigChange}
      />,
    )
    fireEvent.click(screen.getByRole('radio', { name: 'Điều kiện' }))
    expect(onConfigChange).toHaveBeenCalledWith({ flowMode: 'condition' })
    unmount()
    const conditional = { ...pipe, config: { ...pipe.config, flowMode: 'condition' } }
    renderWithProviders(
      <WidgetDesignPanel
        widget={conditional}
        widgets={[conditional]}
        projectId="p"
        onChange={vi.fn()}
        onConfigChange={vi.fn()}
      />,
    )
    expect(screen.getByText('Chọn tag…')).toBeInTheDocument()
    expect(screen.getByText('Chọn ít nhất một tag cho điều kiện.')).toBeInTheDocument()
  })
})
