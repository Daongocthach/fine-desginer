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

describe('dial gauges in the SCADA picker', () => {
  it('lists the dial faces with the meters and returns the chosen style', () => {
    const onSelect = vi.fn<(selection: IconPickerSelection) => void>()
    renderWithProviders(<IconPickerDialog open source="gauge" onOpenChange={vi.fn()} onSelect={onSelect} />)
    fireEvent.click(screen.getByRole('button', { name: 'Đồng hồ bán nguyệt' }))
    expect(onSelect).toHaveBeenCalledWith({ iconSet: 'gauge', style: 'semi' })
  })
})

describe('dial inspector', () => {
  const dial: DesignerWidget = {
    id: 'g1',
    type: 'ICON',
    x: 0,
    y: 0,
    width: 160,
    height: 160,
    rotation: 0,
    zIndex: 0,
    config: { iconSet: 'gauge', gaugeStyle: 'classic', value: 4, min: 0, max: 10, unit: 'bar' },
  }

  it('edits value, min, max and unit', () => {
    const onConfigChange = vi.fn<(patch: WidgetConfig) => void>()
    const onChange = vi.fn<(patch: WidgetPatch) => void>()
    renderWithProviders(
      <WidgetDesignPanel
        widget={dial}
        widgets={[dial]}
        projectId="p"
        onChange={onChange}
        onConfigChange={onConfigChange}
      />,
    )
    const field = (name: string) => screen.getByLabelText(name)
    expect(field('Max')).toHaveValue(10)
    fireEvent.change(field('Max'), { target: { value: '16' } })
    fireEvent.blur(field('Max'))
    expect(onConfigChange).toHaveBeenCalledWith({ max: 16 })
    fireEvent.change(field('Đơn vị'), { target: { value: 'kPa' } })
    fireEvent.blur(field('Đơn vị'))
    expect(onConfigChange).toHaveBeenCalledWith({ unit: 'kPa' })
    fireEvent.click(screen.getByRole('switch', { name: 'Ngưỡng cao' }))
    expect(onConfigChange).toHaveBeenCalledWith({ gaugeHigh: 8 })
  })
})
