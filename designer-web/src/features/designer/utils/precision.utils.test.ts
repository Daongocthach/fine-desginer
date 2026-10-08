import { describe, expect, it } from 'vitest'
import { roundToTenth, snapValue } from './precision.utils'

describe('precision utils', () => {
  it('rounds geometry to one decimal', () => {
    expect(roundToTenth(0.1 + 0.2)).toBe(0.3)
    expect(roundToTenth(12.345)).toBe(12.3)
  })

  it('snaps to the grid, or to 0.1 px when snapping is off', () => {
    expect(snapValue(13.7, true, 10)).toBe(10)
    expect(snapValue(0.34, true, 0.1)).toBe(0.3)
    expect(snapValue(1.26, true, 0.5)).toBe(1.5)
    expect(snapValue(13.74, false, 10)).toBe(13.7)
  })
})
