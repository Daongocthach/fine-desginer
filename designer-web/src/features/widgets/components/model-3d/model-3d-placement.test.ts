import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { groundPosition, modelOrientation } from './model-3d-placement'

describe('model orientation and ground placement', () => {
  it('stands each supported source up axis upright', () => {
    for (const [axis, source] of [
      ['X', new Vector3(1, 0, 0)],
      ['Y', new Vector3(0, 1, 0)],
      ['Z', new Vector3(0, 0, 1)],
    ] as const) {
      const upright = source.clone().applyQuaternion(modelOrientation(axis, [0, 0, 0]))
      expect(upright.distanceTo(new Vector3(0, 1, 0))).toBeLessThan(1e-10)
    }
  })

  it('applies additional rotation after up-axis correction', () => {
    const upright = new Vector3(0, 0, 1).applyQuaternion(modelOrientation('Z', [90, 0, 0]))
    expect(upright.distanceTo(new Vector3(0, 0, 1))).toBeLessThan(1e-10)
  })

  it('moves the grid independently in model-relative units, including below the machine', () => {
    expect(groundPosition([25, -10, 50], 20).toArray()).toEqual([5, -2, 10])
    expect(groundPosition([0, 0, 0], 20).toArray()).toEqual([0, 0, 0])
  })
})
