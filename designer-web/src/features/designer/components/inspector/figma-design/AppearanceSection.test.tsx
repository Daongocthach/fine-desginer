import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import i18n from '@/i18n/config'
import type { DesignerWidget } from '@/features/widgets/types'
import { renderWithProviders } from '@/test/render'
import { AppearanceFields } from './AppearanceSection'

// Labels are read at call time: the test setup switches the language after this module loads.
const INDEPENDENT = () => i18n.t('designer.inspector.frameStyle.independentCorners')
const RADIUS = () => i18n.t('designer.properties.cornerRadius')
const corner = (key: 'cornerTL' | 'cornerTR' | 'cornerBR' | 'cornerBL') => i18n.t(`designer.inspector.frameStyle.${key}`)

function widgetWith(config: Record<string, unknown>) {
  return { id: 'w1', type: 'RECT', config } as unknown as DesignerWidget
}

describe('AppearanceFields corner radius', () => {
  it('seeds all four corners with the current radius when turned on', () => {
    const onConfigChange = vi.fn()
    renderWithProviders(<AppearanceFields widget={widgetWith({ radius: 8 })} onConfigChange={onConfigChange} onChange={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: INDEPENDENT() }))
    expect(onConfigChange).toHaveBeenCalledWith({ radiusCorners: [8, 8, 8, 8] })
  })

  it('shows four corner fields instead of the single radius when independent', () => {
    renderWithProviders(
      <AppearanceFields
        widget={widgetWith({ radius: 8, radiusCorners: [1, 2, 3, 4] })}
        onConfigChange={vi.fn()}
        onChange={vi.fn()}
      />,
    )

    expect(screen.queryByLabelText(RADIUS())).not.toBeInTheDocument()
    expect((screen.getByLabelText(corner('cornerTL')) as HTMLInputElement).value).toBe('1')
    expect((screen.getByLabelText(corner('cornerTR')) as HTMLInputElement).value).toBe('2')
    expect((screen.getByLabelText(corner('cornerBR')) as HTMLInputElement).value).toBe('3')
    expect((screen.getByLabelText(corner('cornerBL')) as HTMLInputElement).value).toBe('4')
  })

  it('writes the changed corner into radiusCorners and keeps the others', () => {
    const onConfigChange = vi.fn()
    renderWithProviders(
      <AppearanceFields
        widget={widgetWith({ radiusCorners: [1, 2, 3, 4] })}
        onConfigChange={onConfigChange}
        onChange={vi.fn()}
      />,
    )

    fireEvent.change(screen.getByLabelText(corner('cornerBR')), { target: { value: '12' } })
    expect(onConfigChange).toHaveBeenLastCalledWith({ radiusCorners: [1, 2, 12, 4] })
  })

  it('turning independent off writes the first corner as the single radius', () => {
    const onConfigChange = vi.fn()
    renderWithProviders(
      <AppearanceFields
        widget={widgetWith({ radiusCorners: [5, 2, 3, 4] })}
        onConfigChange={onConfigChange}
        onChange={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: INDEPENDENT() }))
    expect(onConfigChange).toHaveBeenCalledWith({ radiusCorners: undefined, radius: 5 })
  })

  it('hides the radius and its toggle when radius is false', () => {
    renderWithProviders(
      <AppearanceFields widget={widgetWith({ radius: 8 })} radius={false} onConfigChange={vi.fn()} onChange={vi.fn()} />,
    )

    expect(screen.queryByRole('button', { name: INDEPENDENT() })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(RADIUS())).not.toBeInTheDocument()
  })
})
