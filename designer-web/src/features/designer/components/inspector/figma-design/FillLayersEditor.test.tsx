import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18n from '@/i18n/config'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import { renderWithProviders } from '@/test/render'
import { FillLayersEditor } from './FillLayersEditor'

// Radix Select calls pointer-capture and scroll APIs that jsdom does not implement.
Element.prototype.hasPointerCapture = () => false
Element.prototype.setPointerCapture = () => {}
Element.prototype.releasePointerCapture = () => {}
Element.prototype.scrollIntoView = () => {}

const t = (key: string) => i18n.t(`designer.inspector.frameStyle.${key}`)

function renderEditor(config: WidgetConfig) {
  const widget: DesignerWidget = {
    id: 'w1',
    type: 'PANEL',
    x: 0,
    y: 0,
    width: 200,
    height: 100,
    rotation: 0,
    zIndex: 0,
    config,
  }
  const onConfigChange = vi.fn()
  renderWithProviders(<FillLayersEditor widget={widget} onConfigChange={onConfigChange} />)
  return { onConfigChange }
}

describe('FillLayersEditor', () => {
  it('adds a linear gradient layer with the default stops', async () => {
    const { onConfigChange } = renderEditor({})
    await userEvent.click(screen.getByRole('button', { name: t('addFill') }))
    expect(onConfigChange).toHaveBeenCalledWith({
      fills: [
        {
          type: 'linear',
          angle: 180,
          stops: [
            { color: '#ffffff', position: 0 },
            { color: '#94a3b8', position: 100 },
          ],
        },
      ],
    })
  })

  it('replaces a layer when its type changes, keeping visibility, opacity and blend mode', async () => {
    const { onConfigChange } = renderEditor({
      fills: [{ type: 'solid', color: '#112233', hidden: true, opacity: 0.5, blendMode: 'multiply' }],
    })
    const typeSelect = screen.getByRole('combobox', { name: t('type') })
    await userEvent.click(typeSelect)
    await userEvent.click(
      await screen.findByRole('option', { name: i18n.t('designer.inspector.frameStyle.fillTypes.pattern') }),
    )
    expect(onConfigChange).toHaveBeenCalledWith({
      fills: [
        {
          type: 'pattern',
          pattern: 'hatch',
          color: '#94a3b8',
          spacing: 8,
          thickness: 1.5,
          hidden: true,
          opacity: 0.5,
          blendMode: 'multiply',
        },
      ],
    })
  })

  it('removes one layer from the list', async () => {
    const first = { type: 'solid' as const, color: '#000000' }
    const second = { type: 'solid' as const, color: '#ffffff' }
    const { onConfigChange } = renderEditor({ fills: [first, second] })
    await userEvent.click(screen.getAllByRole('button', { name: t('remove') })[0])
    expect(onConfigChange).toHaveBeenLastCalledWith({ fills: [second] })
  })

  it('unsets the fills key when the last layer is removed', async () => {
    const { onConfigChange } = renderEditor({ fills: [{ type: 'solid', color: '#000000' }] })
    await userEvent.click(screen.getByRole('button', { name: t('remove') }))
    expect(onConfigChange).toHaveBeenLastCalledWith({ fills: undefined })
  })
})
