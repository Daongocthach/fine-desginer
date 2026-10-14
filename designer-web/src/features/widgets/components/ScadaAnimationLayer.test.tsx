import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { readScadaAnimation } from '../utils/scada-animation.utils'
import { ScadaAnimationLayer } from './ScadaAnimationLayer'

const draw = (config: Record<string, unknown>, running = true) =>
  render(
    <ScadaAnimationLayer
      viewWidth={400}
      viewHeight={400}
      fill={false}
      settings={readScadaAnimation(config)}
      running={running}
    >
      <img alt="pump" />
    </ScadaAnimationLayer>,
  ).container

describe('ScadaAnimationLayer', () => {
  it('turns an impeller over the pump casing', () => {
    const container = draw({ symbol: 'centrifugal-pump' })
    expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 400 400')
    expect(container.querySelector('animateTransform[type="rotate"]')).not.toBeNull()
    expect(container.querySelector('g[transform="translate(200 188)"]')).not.toBeNull()
  })

  it('makes bubbles rise and chevrons move in a tank', () => {
    expect(draw({ symbol: 'vertical-tank' }).querySelectorAll('circle animate[attributeName="cy"]')).toHaveLength(7)
    expect(draw({ symbol: 'vertical-tank', animEffect: 'drain' }).querySelectorAll('animateTransform')).toHaveLength(3)
  })

  it('glows or shakes the whole symbol with CSS', () => {
    const glow = draw({ symbol: 'left-motor-pump' })
    expect(glow.firstElementChild?.className).toContain('hmi-anim-pulse')
    expect(glow.querySelector('svg')).toBeNull()
    expect(draw({ animEffect: 'vibrate' }).firstElementChild?.className).toContain('hmi-anim-vibrate')
  })

  it('draws the symbol alone when stopped', () => {
    const container = draw({ symbol: 'centrifugal-pump' }, false)
    expect(container.querySelector('[data-scada-animation]')).toBeNull()
    expect(container.querySelector('img')).not.toBeNull()
  })
})
