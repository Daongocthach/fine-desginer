import { describe, expect, it } from 'vitest'
import { renderWithProviders } from '@/test/render'
import type { DesignerWidget } from '../types'
import { WidgetRenderer } from './WidgetRenderer'

const reading = (value: unknown) => ({ value, quality: 'Good', timestamp: 't', datasourceId: 'd' })

function led(config: Record<string, unknown> = {}): DesignerWidget {
  return {
    id: 'led',
    type: 'LED',
    x: 0,
    y: 0,
    width: 120,
    height: 32,
    rotation: 0,
    zIndex: 0,
    config: { label: 'Pump', colorOn: '#00ff00', colorOff: '#333333', ...config },
    bindings: [{ property: 'value', tagId: 'run' }],
  }
}

function dotColor(container: HTMLElement) {
  return (container.querySelector('span[aria-hidden="true"]') as HTMLElement).style.backgroundColor
}

describe('LED truthiness', () => {
  it.each(['off', '0', 'false', 0, 'stopped', false, ''])('shows the off color for %j', (value) => {
    const { container } = renderWithProviders(<WidgetRenderer widget={led()} values={{ run: reading(value) }} />)
    expect(dotColor(container)).toBe('rgb(51, 51, 51)')
  })

  it.each(['on', 'running', '1', 'true', true, 5])('shows the on color for %j', (value) => {
    const { container } = renderWithProviders(<WidgetRenderer widget={led()} values={{ run: reading(value) }} />)
    expect(dotColor(container)).toBe('rgb(0, 255, 0)')
  })

  it('uses the default colors and the static state without a binding', () => {
    const off = { ...led({ colorOn: undefined, colorOff: undefined, state: 'off' }), bindings: [] }
    const { container, unmount } = renderWithProviders(<WidgetRenderer widget={off} />)
    expect(dotColor(container)).toBe('rgb(71, 85, 105)')
    unmount()
    const on = { ...off, config: { ...off.config, state: 'running' } }
    const view = renderWithProviders(<WidgetRenderer widget={on} />)
    expect(dotColor(view.container)).toBe('rgb(34, 197, 94)')
  })
})
