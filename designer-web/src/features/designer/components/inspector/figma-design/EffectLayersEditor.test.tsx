import { describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { render, screen } from '@testing-library/react'
import i18n from '@/i18n/config'
import type { DesignerWidget } from '@/features/widgets/types'
import { EffectLayersEditor } from './EffectLayersEditor'
import { TextEffectsFields } from './TextEffectsFields'

// jsdom lacks the pointer-capture and scroll APIs that Radix Select calls when it opens.
Element.prototype.hasPointerCapture = () => false
Element.prototype.releasePointerCapture = () => {}
Element.prototype.scrollIntoView = () => {}

const t = (key: string) => i18n.t(`designer.inspector.frameStyle.${key}`)

function widgetWith(config: Record<string, unknown>) {
  return { id: 'w1', type: 'BUTTON', config } as unknown as DesignerWidget
}

describe('EffectLayersEditor', () => {
  it('adds a drop shadow with the default values', async () => {
    const user = userEvent.setup()
    const onConfigChange = vi.fn()
    render(<EffectLayersEditor widget={widgetWith({})} onConfigChange={onConfigChange} />)

    await user.click(screen.getByRole('button', { name: t('addEffect') }))

    expect(onConfigChange).toHaveBeenCalledWith({
      effects: [{ type: 'drop-shadow', x: 0, y: 4, blur: 8, spread: 0, color: 'rgba(0,0,0,0.25)' }],
    })
  })

  it('switches a drop shadow to inner shadow and keeps its values', async () => {
    const user = userEvent.setup()
    const onConfigChange = vi.fn()
    const effects = [{ type: 'drop-shadow', x: 2, y: 3, blur: 5, spread: 1, color: '#000000' }]
    render(<EffectLayersEditor widget={widgetWith({ effects })} onConfigChange={onConfigChange} />)

    await user.click(screen.getByRole('combobox', { name: t('type') }))
    await user.click(
      screen.getByRole('option', { name: i18n.t(`designer.inspector.frameStyle.effectTypes.inner-shadow`) }),
    )

    expect(onConfigChange).toHaveBeenCalledWith({ effects: [{ ...effects[0], type: 'inner-shadow' }] })
  })
})

describe('TextEffectsFields', () => {
  it('turns the text glow on with the default cyan shadow', async () => {
    const user = userEvent.setup()
    const onConfigChange = vi.fn()
    render(<TextEffectsFields widget={widgetWith({})} onConfigChange={onConfigChange} />)

    await user.click(screen.getByRole('switch', { name: t('textShadow') }))

    expect(onConfigChange).toHaveBeenCalledWith({ textShadow: { x: 0, y: 0, blur: 6, color: '#22d3ee' } })
  })

  it('the Glow button centres the text shadow', async () => {
    const user = userEvent.setup()
    const onConfigChange = vi.fn()
    const textShadow = { x: 3, y: 2, blur: 6, color: '#22d3ee' }
    render(<TextEffectsFields widget={widgetWith({ textShadow })} onConfigChange={onConfigChange} />)

    await user.click(screen.getByRole('button', { name: t('textGlow') }))

    expect(onConfigChange).toHaveBeenCalledWith({ textShadow: { ...textShadow, x: 0, y: 0 } })
  })
})
