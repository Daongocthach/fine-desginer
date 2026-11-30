import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SwitchWidget } from './SwitchWidget'

describe('SwitchWidget theme colours', () => {
  it('draws the track from HMI tokens while no colour is configured', () => {
    const base = { id: 'sw', type: 'SWITCH', x: 0, y: 0, width: 80, height: 40 }
    const on = render(<SwitchWidget widget={{ ...base, config: { value: true } } as never} />)
    expect(on.container.innerHTML).toContain('var(--hmi-ok)')
    const off = render(<SwitchWidget widget={{ ...base, config: { value: false } } as never} />)
    expect(off.container.innerHTML).toContain('var(--hmi-border)')
  })

  it('lets the configured colour win', () => {
    const widget = { id: 'sw', type: 'SWITCH', config: { value: true, activeColor: '#ff0000' } }
    const { container } = render(<SwitchWidget widget={widget as never} />)
    expect(container.innerHTML).not.toContain('var(--hmi-ok)')
  })
})
