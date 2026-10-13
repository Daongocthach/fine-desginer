import { describe, expect, it } from 'vitest'
import { widgetBlinkPeriod, widgetMotionTransform } from './widget-motion.utils'

describe('widget motion', () => {
  it('builds the transform of bound movement, rotation and size', () => {
    expect(widgetMotionTransform({ moveX: 10, moveY: '-5', rotate: 45, scale: 1.5 })).toBe(
      'translate(10px, -5px) rotate(45deg) scale(1.5)',
    )
    expect(widgetMotionTransform({ moveX: 0, rotate: 360, scale: 1 })).toBeUndefined()
    expect(widgetMotionTransform({ moveX: 'abc' })).toBeUndefined()
  })

  it('blinks while `blink` is active, with a bounded period', () => {
    expect(widgetBlinkPeriod({ blink: true })).toBe(1000)
    expect(widgetBlinkPeriod({ blink: 1, blinkPeriodMs: 50 })).toBe(300)
    expect(widgetBlinkPeriod({ blink: false })).toBeUndefined()
  })
})
