import { describe, expect, it } from 'vitest'
import { applyTransform } from '@/features/widgets/utils/binding-values.utils'
import { widgetSpinPeriod } from '@/features/widgets/utils/widget-motion.utils'
import {
  defaultMotionSettings,
  motionSettingsOf,
  motionTransform,
  speedOf,
  SPIN_SPEEDS,
  type MotionEffectKind,
  type MotionEffectSettings,
} from './motion-effects.utils'

const run = (kind: MotionEffectKind, settings: MotionEffectSettings, value: unknown) =>
  applyTransform(value, { property: kind, transform: motionTransform(kind, settings) })

describe('motion effects', () => {
  it('maps a tag range onto the effect range and clamps outside it', () => {
    const settings = { ...defaultMotionSettings('moveX'), inputFrom: 0, inputTo: 1000, outputFrom: 0, outputTo: 200 }
    expect(run('moveX', settings, 500)).toBe(100)
    expect(run('moveX', settings, 2000)).toBe(200)
    expect(run('moveX', settings, -5)).toBe(0)
  })

  it('stores opacity and size in runtime units while the card shows %', () => {
    const fade = { ...defaultMotionSettings('opacity'), mode: 'when' as const, condition: 'off' as const, onValue: 30 }
    expect(run('opacity', fade, 0)).toBe(0.3)
    expect(run('opacity', fade, 1)).toBe(1)
    const grow = { ...defaultMotionSettings('scale'), condition: 'gt' as const, conditionValue: 80, onValue: 150 }
    expect(run('scale', grow, 90)).toBe(1.5)
    expect(run('scale', grow, 10)).toBe(1)
  })

  it('turns blink and spin on with the tag, booleans included', () => {
    const blink = defaultMotionSettings('blink')
    expect(run('blink', blink, true)).toBe(true)
    expect(run('blink', blink, 3)).toBe(true)
    expect(run('blink', blink, false)).toBe(false)
    expect(run('spin', { ...blink, condition: 'off' }, 0)).toBe(true)
  })

  it('reads the settings back from the binding, and older bindings from their transform', () => {
    const settings = { ...defaultMotionSettings('rotate'), outputTo: 90 }
    expect(motionSettingsOf('rotate', { transform: motionTransform('rotate', settings) })).toEqual(settings)
    expect(motionSettingsOf('rotate', { transform: {} }).mode).toBe('direct')
    const legacy = motionSettingsOf('blink', { config: { rules: [{ op: '>', value: 80, result: true }] } })
    expect(legacy).toMatchObject({ mode: 'when', condition: 'gt', conditionValue: 80 })
  })

  it('spins only while active, reversed on request', () => {
    expect(widgetSpinPeriod({ spin: false })).toBeUndefined()
    expect(widgetSpinPeriod({ spin: true })).toBe(2000)
    expect(widgetSpinPeriod({ spin: 1, spinPeriodMs: 800, spinReverse: true })).toBe(-800)
    expect(speedOf(SPIN_SPEEDS, 900)).toBe('fast')
  })
})
