import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import i18n from '@/i18n/config'
import type { DesignerWidget } from '@/features/widgets/types'
import { renderWithProviders } from '@/test/render'
import { StrokeFields } from './StrokeSection'

const sideButton = (side: 'sideTop' | 'sideRight' | 'sideBottom' | 'sideLeft') =>
  screen.getByRole('button', { name: i18n.t(`designer.inspector.frameStyle.${side}`) })

function widgetWith(config: Record<string, unknown>) {
  return { id: 'w1', type: 'RECT', config } as unknown as DesignerWidget
}

describe('StrokeFields border sides', () => {
  it('shows all four sides as drawn when borderSides is unset', () => {
    renderWithProviders(<StrokeFields widget={widgetWith({ borderWidth: 2, borderColor: '#000000' })} onConfigChange={vi.fn()} />)

    for (const side of ['sideTop', 'sideRight', 'sideBottom', 'sideLeft'] as const) {
      expect(sideButton(side)).toHaveAttribute('aria-pressed', 'true')
    }
  })

  it('turns one side off and writes the other three', () => {
    const onConfigChange = vi.fn()
    renderWithProviders(<StrokeFields widget={widgetWith({ borderWidth: 2, borderColor: '#000000' })} onConfigChange={onConfigChange} />)

    fireEvent.click(sideButton('sideTop'))
    expect(onConfigChange).toHaveBeenCalledWith({
      borderSides: { top: false, right: true, bottom: true, left: true },
    })
  })

  it('keeps the stored sides when toggling another one', () => {
    const onConfigChange = vi.fn()
    renderWithProviders(
      <StrokeFields
        widget={widgetWith({ borderWidth: 2, borderColor: '#000000', borderSides: { top: true, right: false, bottom: true, left: true } })}
        onConfigChange={onConfigChange}
      />,
    )

    expect(sideButton('sideRight')).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(sideButton('sideBottom'))
    expect(onConfigChange).toHaveBeenCalledWith({
      borderSides: { top: true, right: false, bottom: false, left: true },
    })
  })

  it('clears borderSides when all four sides are on again', () => {
    const onConfigChange = vi.fn()
    renderWithProviders(
      <StrokeFields
        widget={widgetWith({ borderWidth: 2, borderColor: '#000000', borderSides: { top: false, right: true, bottom: true, left: true } })}
        onConfigChange={onConfigChange}
      />,
    )

    fireEvent.click(sideButton('sideTop'))
    expect(onConfigChange).toHaveBeenCalledWith({ borderSides: undefined })
  })
})
