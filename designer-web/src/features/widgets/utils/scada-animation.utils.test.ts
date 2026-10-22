import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '../types'
import {
  isScadaAnimationRunning,
  readScadaAnimation,
  scadaAnimationModeOf,
  scadaAnimationPreset,
} from './scada-animation.utils'

const symbol = (config: Record<string, unknown>, bindings: DesignerWidget['bindings'] = []): DesignerWidget => ({
  id: 'w',
  type: 'ICON',
  x: 0,
  y: 0,
  width: 120,
  height: 120,
  rotation: 0,
  zIndex: 0,
  config: { iconSet: 'scada', symbol: 'template-motor-pump', ...config },
  bindings,
})

describe('SCADA symbol animation settings', () => {
  it('uses the measured impeller of known pumps and category defaults for others', () => {
    expect(scadaAnimationPreset('template-motor-pump')).toMatchObject({ effect: 'spin', x: 26, y: 49.5 })
    expect(scadaAnimationPreset('template-raw-water-basin').effect).toBe('bubbles')
    // No measured preset: the valve gets the general default.
    expect(scadaAnimationPreset('template-valve').effect).toBe('pulse')
  })

  it('keeps older widgets still and reads custom values within limits', () => {
    expect(scadaAnimationModeOf({})).toBe('off')
    const settings = readScadaAnimation({
      symbol: 'template-water-tank',
      animEffect: 'fill',
      animSpeed: 99,
      animX: '30',
    })
    expect(settings).toMatchObject({ effect: 'fill', speed: 5, x: 30, y: 64 })
  })
})

describe('SCADA symbol animation run mode', () => {
  it('runs always in auto mode and never when off', () => {
    expect(isScadaAnimationRunning(symbol({ animMode: 'auto' }), { runtime: true })).toBe(true)
    expect(isScadaAnimationRunning(symbol({ animMode: 'off' }))).toBe(false)
  })

  it('follows the bound condition', () => {
    const bound = symbol({ animMode: 'condition' }, [{ property: 'animActive', tagId: 'run' }])
    const snapshot = { run: { value: 1, quality: 'GOOD' } } as never
    expect(isScadaAnimationRunning(bound, { runtime: true, snapshot, values: { animActive: true } })).toBe(true)
    expect(isScadaAnimationRunning(bound, { runtime: true, snapshot, values: { animActive: false } })).toBe(false)
    // No usable result: stopped at runtime, still animated while designing.
    expect(isScadaAnimationRunning(bound, { runtime: true, snapshot: {} as never, values: {} })).toBe(false)
    expect(isScadaAnimationRunning(bound, { runtime: false, snapshot: {} as never, values: {} })).toBe(true)
  })

  it('falls back to the device status without a condition', () => {
    const status = (state: string) =>
      symbol({ animMode: 'condition', iconStatusEnabled: true, iconResolvedState: state })
    expect(isScadaAnimationRunning(status('running'), { runtime: true })).toBe(true)
    expect(isScadaAnimationRunning(status('stopped'), { runtime: true })).toBe(false)
    expect(isScadaAnimationRunning(symbol({ animMode: 'condition' }), { runtime: true })).toBe(false)
  })
})
