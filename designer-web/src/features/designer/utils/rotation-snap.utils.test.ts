import { describe, expect, it } from 'vitest'
import { calculateRotationSnap } from './smart-guides.utils'

describe('calculateRotationSnap', () => {
  it('snaps near 0 degrees to 0 cardinal', () => {
    const res = calculateRotationSnap({ rawAngle: 3 })
    expect(res.snapped).toBe(true)
    expect(res.rotation).toBe(0)
    expect(res.guide?.kind).toBe('cardinal')
    expect(res.guide?.angle).toBe(0)
  })

  it('snaps near 358 degrees to 0 cardinal', () => {
    const res = calculateRotationSnap({ rawAngle: 358 })
    expect(res.snapped).toBe(true)
    expect(res.rotation).toBe(0)
    expect(res.guide?.kind).toBe('cardinal')
  })

  it('snaps near 90 degrees to 90 cardinal', () => {
    const res = calculateRotationSnap({ rawAngle: 92 })
    expect(res.snapped).toBe(true)
    expect(res.rotation).toBe(90)
    expect(res.guide?.kind).toBe('cardinal')
  })

  it('snaps near 180 degrees to 180 cardinal', () => {
    const res = calculateRotationSnap({ rawAngle: 177 })
    expect(res.snapped).toBe(true)
    expect(res.rotation).toBe(180)
    expect(res.guide?.kind).toBe('cardinal')
  })

  it('snaps near 270 degrees to 270 cardinal', () => {
    const res = calculateRotationSnap({ rawAngle: 274 })
    expect(res.snapped).toBe(true)
    expect(res.rotation).toBe(270)
    expect(res.guide?.kind).toBe('cardinal')
  })

  it('snaps near diagonal angles (45, 135, 225, 315)', () => {
    const res45 = calculateRotationSnap({ rawAngle: 43 })
    expect(res45.snapped).toBe(true)
    expect(res45.rotation).toBe(45)
    expect(res45.guide?.kind).toBe('diagonal')

    const res135 = calculateRotationSnap({ rawAngle: 137 })
    expect(res135.snapped).toBe(true)
    expect(res135.rotation).toBe(135)
    expect(res135.guide?.kind).toBe('diagonal')

    const res225 = calculateRotationSnap({ rawAngle: 223 })
    expect(res225.snapped).toBe(true)
    expect(res225.rotation).toBe(225)
    expect(res225.guide?.kind).toBe('diagonal')

    const res315 = calculateRotationSnap({ rawAngle: 317 })
    expect(res315.snapped).toBe(true)
    expect(res315.rotation).toBe(315)
    expect(res315.guide?.kind).toBe('diagonal')
  })

  it('does not snap when angle is outside threshold without shift', () => {
    const res = calculateRotationSnap({ rawAngle: 23 })
    expect(res.snapped).toBe(false)
    expect(res.rotation).toBe(23)
    expect(res.guide).toBeNull()
  })

  it('snaps in 15-degree steps when Shift is held', () => {
    const res1 = calculateRotationSnap({ rawAngle: 23, shiftKey: true })
    expect(res1.snapped).toBe(true)
    expect(res1.rotation).toBe(30)

    const res2 = calculateRotationSnap({ rawAngle: 44, shiftKey: true })
    expect(res2.snapped).toBe(true)
    expect(res2.rotation).toBe(45)
    expect(res2.guide?.kind).toBe('diagonal')

    const res3 = calculateRotationSnap({ rawAngle: 91, shiftKey: true })
    expect(res3.snapped).toBe(true)
    expect(res3.rotation).toBe(90)
    expect(res3.guide?.kind).toBe('cardinal')
  })
})
