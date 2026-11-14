import { describe, expect, it, vi } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import i18n from '@/i18n/config'
import type { DesignerWidget } from '@/features/widgets/types'
import { renderWithProviders } from '@/test/render'
import { FilterSection } from './FilterSection'

function makeWidget(config: DesignerWidget['config'] = {}): DesignerWidget {
  return { id: 'w1', type: 'PANEL', x: 0, y: 0, width: 200, height: 100, rotation: 0, zIndex: 0, config }
}

const label = (key: string) => i18n.t(`designer.inspector.frameStyle.${key}`)

describe('FilterSection', () => {
  it('collapses when no filter, blend mode or clip shape is set', () => {
    renderWithProviders(<FilterSection widget={makeWidget()} onConfigChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: label('filters') })).toHaveAttribute('aria-expanded', 'false')
  })

  it('opens when a filter is already set', () => {
    renderWithProviders(<FilterSection widget={makeWidget({ filter: { sepia: 30 } })} onConfigChange={vi.fn()} />)
    expect(screen.getByRole('button', { name: label('filters') })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByLabelText(label('sepia'))).toHaveValue(30)
  })

  it('writes a filter value and removes the key when it returns to neutral', () => {
    const onConfigChange = vi.fn()
    renderWithProviders(
      <FilterSection
        widget={makeWidget({ filter: { grayscale: 40, brightness: 120 } })}
        onConfigChange={onConfigChange}
      />,
    )
    fireEvent.change(screen.getByLabelText(label('grayscale')), { target: { value: '60' } })
    expect(onConfigChange).toHaveBeenLastCalledWith({ filter: { grayscale: 60, brightness: 120 } })

    fireEvent.change(screen.getByLabelText(label('brightness')), { target: { value: '100' } })
    expect(onConfigChange).toHaveBeenLastCalledWith({ filter: { grayscale: 40 } })
  })

  it('resets all filters', () => {
    const onConfigChange = vi.fn()
    renderWithProviders(
      <FilterSection widget={makeWidget({ filter: { grayscale: 40 } })} onConfigChange={onConfigChange} />,
    )
    fireEvent.click(screen.getByRole('button', { name: label('resetFilters') }))
    expect(onConfigChange).toHaveBeenCalledWith({ filter: undefined })
  })

  it('chooses a clip shape and writes none as undefined', () => {
    const onConfigChange = vi.fn()
    renderWithProviders(<FilterSection widget={makeWidget({ clipShape: 'circle' })} onConfigChange={onConfigChange} />)
    const trigger = screen.getByRole('combobox', { name: label('clipShape') })
    fireEvent.keyDown(trigger, { key: 'Enter' })
    fireEvent.keyDown(screen.getByRole('option', { name: label('clipShapes.none') }), { key: 'Enter' })
    expect(onConfigChange).toHaveBeenLastCalledWith({ clipShape: undefined })
  })
})
