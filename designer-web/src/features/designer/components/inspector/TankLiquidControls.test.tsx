import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import { WidgetDesignPanel } from './WidgetDesignPanel'

vi.mock('@/features/tags/hooks', () => ({
  useProjectTags: () => ({ data: [], isLoading: false }),
  useProjectTagSummary: () => ({ data: undefined }),
}))

const tank = (config: WidgetConfig): DesignerWidget => ({
  id: 't1',
  type: 'ICON',
  x: 0,
  y: 0,
  width: 120,
  height: 200,
  rotation: 0,
  zIndex: 0,
  config: { iconSet: 'scada', symbol: 'vertical-tank-hp', ...config },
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

describe('tank liquid controls', () => {
  it.each([
    ['template-water-tank', 'BỒN NƯỚC SẠCH'],
    ['template-raw-water-basin', 'BỂ NƯỚC THÔ'],
  ])('exposes the existing title of %s with the level off', (symbol, title) => {
    const onConfigChange = renderPanel(tank({ symbol }))
    const input = screen.getByLabelText('Tiêu đề bồn/bể')
    expect(input).toHaveValue(title)
    fireEvent.change(input, { target: { value: 'Bể mới' } })
    fireEvent.blur(input)
    expect(onConfigChange).toHaveBeenCalledWith({ scadaTankTitle: 'Bể mới' })
  })

  it('edits the tank title while the dynamic level is off', () => {
    const onConfigChange = renderPanel(tank({ scadaTankTitle: 'Bồn số 1' }))
    const input = screen.getByLabelText('Tiêu đề bồn/bể')
    expect(input).toHaveValue('Bồn số 1')
    fireEvent.change(input, { target: { value: 'Bồn số 2' } })
    fireEvent.blur(input)
    expect(onConfigChange).toHaveBeenCalledWith({ scadaTankTitle: 'Bồn số 2' })
  })

  it('turns the level on for a flat water tank and fills its body', () => {
    const onConfigChange = renderPanel(tank({}))
    fireEvent.click(screen.getByRole('switch', { name: 'Mực nước động' }))
    expect(onConfigChange).toHaveBeenCalledWith({
      scadaLevel: 50,
      scadaLevelMin: 0,
      scadaLevelMax: 100,
      scadaLevelBody: true,
    })
  })

  it('configures thresholds, arrow, value and scale', () => {
    const onConfigChange = renderPanel(tank({ scadaLevel: 3, scadaLevelMax: 5 }))
    fireEvent.click(screen.getByRole('switch', { name: 'Ngưỡng cao (High)' }))
    expect(onConfigChange).toHaveBeenCalledWith({ scadaLevelHigh: 4.5 })
    fireEvent.click(screen.getByRole('switch', { name: 'Mũi tên tăng/giảm' }))
    expect(onConfigChange).toHaveBeenCalledWith({ scadaLevelTrend: true })
    fireEvent.click(screen.getByRole('radio', { name: 'Giá trị' }))
    expect(onConfigChange).toHaveBeenCalledWith({ scadaLevelDisplay: 'value' })
    fireEvent.click(screen.getByRole('switch', { name: 'Thang chia min–max' }))
    expect(onConfigChange).toHaveBeenCalledWith({ scadaLevelScale: true })
  })

  it('edits min–max of a template tank on the keys its level really uses', () => {
    const onConfigChange = renderPanel(
      tank({
        symbol: 'cylindrical-tank',
        iconLevelProperty: 'value',
        value: 2.1,
        min: 0,
        max: 3.5,
        scadaLevelMin: 0,
        scadaLevelMax: 100,
      }),
    )
    expect(screen.getByRole('switch', { name: 'Mực nước động' })).toBeChecked()
    expect(screen.getByLabelText('Max (đỉnh bồn = 100%)')).toHaveValue(3.5)
    fireEvent.change(screen.getByLabelText('Max (đỉnh bồn = 100%)'), { target: { value: '4' } })
    fireEvent.blur(screen.getByLabelText('Max (đỉnh bồn = 100%)'))
    expect(onConfigChange).toHaveBeenCalledWith({ max: 4 })
  })
})
