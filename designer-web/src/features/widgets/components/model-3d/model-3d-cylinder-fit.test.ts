import { BoxGeometry, CylinderGeometry, Matrix4, Quaternion, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { fitCylinderAt, smallestEigenvector } from './model-3d-cylinder-fit'

/** A tilted shaft: radius 0.3 along (1, 1, 0), centred on (2, -1, 0.5). */
function tiltedShaft() {
  const geometry = new CylinderGeometry(0.3, 0.3, 1, 32, 2)
  const direction = new Vector3(1, 1, 0).normalize()
  const toModel = new Matrix4().compose(
    new Vector3(2, -1, 0.5),
    new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction),
    new Vector3(1, 1, 1),
  )
  return { geometry, direction, toModel }
}

describe('smallestEigenvector', () => {
  it('finds the direction with the smallest spread', () => {
    const { vector, values } = smallestEigenvector([
      [4, 0, 0],
      [0, 1, 0],
      [0, 0, 9],
    ])
    expect(Math.abs(vector.y)).toBeCloseTo(1)
    expect(values).toEqual([1, 4, 9])
  })
})

describe('fitCylinderAt', () => {
  it('fits the axis and radius of a round face at any angle', () => {
    const { geometry, direction, toModel } = tiltedShaft()
    // Triangle 5 is on the side wall (the caps come after the wall in CylinderGeometry).
    const hit = new Vector3(0.3, 0.2, 0).applyMatrix4(toModel)
    const cylinder = fitCylinderAt(geometry, 5, toModel, hit)
    expect(cylinder).not.toBeNull()
    const axis = new Vector3(...cylinder!.axis)
    expect(Math.abs(axis.dot(direction))).toBeCloseTo(1, 4)
    expect(cylinder!.radius).toBeGreaterThan(0.28)
    expect(cylinder!.radius).toBeLessThanOrEqual(0.3001)
    // The origin is on the axis, next to the click.
    const centre = new Vector3(2, -1, 0.5)
    const pivot = new Vector3(...cylinder!.pivot)
    const offset = pivot.clone().sub(centre)
    expect(offset.clone().addScaledVector(direction, -offset.dot(direction)).length()).toBeLessThan(1e-3)
    expect(offset.dot(direction)).toBeCloseTo(hit.clone().sub(centre).dot(direction), 3)
  })

  it('gives the largest axis component a positive sign', () => {
    const geometry = new CylinderGeometry(1, 1, 2, 24)
    const flipped = new Matrix4().makeRotationX(Math.PI)
    const cylinder = fitCylinderAt(geometry, 0, flipped, new Vector3(1, 0, 0))
    expect(cylinder?.axis).toEqual([0, 1, 0])
  })

  it('refuses a flat face', () => {
    const geometry = new BoxGeometry(1, 1, 1)
    expect(fitCylinderAt(geometry, 0, new Matrix4(), new Vector3(0.5, 0, 0))).toBeNull()
  })

  it('refuses a triangle outside the geometry', () => {
    const { geometry, toModel } = tiltedShaft()
    expect(fitCylinderAt(geometry, 100_000, toModel, new Vector3())).toBeNull()
  })
})
