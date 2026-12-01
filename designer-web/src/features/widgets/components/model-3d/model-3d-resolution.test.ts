import { describe, expect, it } from 'vitest'
import { AdaptiveResolution } from './model-3d-resolution'

function renderer() {
  const ratios: number[] = []
  return { ratios, setPixelRatio: (value: number) => ratios.push(value) }
}

/** Renders frames every `step` ms for `duration` ms from `start`; returns the end time. */
function run(resolution: AdaptiveResolution, start: number, step: number, duration: number) {
  for (let time = start; time <= start + duration; time += step) resolution.frame(time)
  return start + duration
}

describe('AdaptiveResolution', () => {
  it('lowers the pixel ratio of a HiDPI screen while frames are slow, never below the screen', () => {
    const target = renderer()
    const resolution = new AdaptiveResolution(target, 2)
    expect(resolution.pixelRatio).toBe(2)
    run(resolution, 1000, 50, 10_000) // 20 FPS
    expect(resolution.pixelRatio).toBe(1)
    expect(Math.min(...target.ratios)).toBe(1)
  })

  it('raises it again once there is headroom', () => {
    const resolution = new AdaptiveResolution(renderer(), 2)
    const end = run(resolution, 1000, 50, 4000)
    expect(resolution.pixelRatio).toBeLessThan(2)
    run(resolution, end + 16, 16, 10_000) // 60 FPS
    expect(resolution.pixelRatio).toBe(2)
  })

  it('ignores on-demand renders far apart', () => {
    const resolution = new AdaptiveResolution(renderer(), 2)
    run(resolution, 1000, 500, 20_000)
    expect(resolution.pixelRatio).toBe(2)
  })

  it('leaves a standard screen at its resolution', () => {
    const resolution = new AdaptiveResolution(renderer(), 1)
    run(resolution, 1000, 100, 10_000)
    expect(resolution.pixelRatio).toBe(1)
  })
})
