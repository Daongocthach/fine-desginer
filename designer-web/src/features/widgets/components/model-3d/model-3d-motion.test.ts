import { BoxGeometry, Group, Mesh, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { PartMotion } from './model-3d-motion'

function setup() {
  const root = new Group()
  const arm = new Mesh(new BoxGeometry(1, 1, 1))
  const gripper = new Mesh(new BoxGeometry(1, 1, 1))
  gripper.position.set(2, 0, 0)
  arm.add(gripper)
  root.add(arm)
  const parts: Record<string, Mesh> = { '0': arm, '0/0': gripper }
  const motion = new PartMotion(
    (key) => parts[key],
    () => root.updateMatrixWorld(true),
  )
  const world = (mesh: Mesh) => {
    root.updateMatrixWorld(true)
    return mesh.getWorldPosition(new Vector3())
  }
  return { root, arm, gripper, motion, world }
}

describe('PartMotion', () => {
  it('moves a part along its axis by a share of the model size', () => {
    const { arm, motion } = setup()
    expect(motion.update({ '0': { move: 25 } }, { '0': { axis: 'x' } }, 4, 0)).toBe(false)
    expect(arm.position.x).toBeCloseTo(1)
  })

  it('converts the travel into a scaled parent frame', () => {
    const { root, gripper, motion } = setup()
    root.scale.setScalar(0.001)
    motion.update({ '0/0': { move: 50 } }, { '0/0': { axis: 'y' } }, 2, 0)
    // 50 % of 2 world units is 1000 parent units.
    expect(gripper.position.y).toBeCloseTo(1000)
  })

  it('carries children with a turning parent', () => {
    const { gripper, motion, world } = setup()
    motion.update({ '0': { angle: 90 } }, {}, 1, 0)
    // The pivot is the centre of the arm with its gripper (x = 1).
    const position = world(gripper)
    expect(position.x).toBeCloseTo(1)
    expect(position.z).toBeCloseTo(-1)
  })

  it('eases to a new value over the motion time, then settles', () => {
    const { arm, motion } = setup()
    const styles = { '0': { axis: 'x' as const, motionTime: 1 } }
    motion.update({ '0': { move: 0 } }, styles, 1, 0)
    expect(motion.update({ '0': { move: 100 } }, styles, 1, 0)).toBe(true)
    expect(arm.position.x).toBe(0)
    motion.update({ '0': { move: 100 } }, styles, 1, 0.5)
    expect(arm.position.x).toBeGreaterThan(0.7)
    expect(arm.position.x).toBeLessThan(0.8)
    for (let i = 0; i < 20; i++) motion.update({ '0': { move: 100 } }, styles, 1, 0.5)
    expect(arm.position.x).toBe(1)
    expect(motion.update({ '0': { move: 100 } }, styles, 1, 0.1)).toBe(false)
  })

  it('returns parts that are no longer driven to their file pose', () => {
    const { arm, motion } = setup()
    motion.update({ '0': { move: 50, angle: 30 } }, {}, 2, 0)
    motion.update({}, {}, 2, 0)
    expect(arm.position.toArray()).toEqual([0, 0, 0])
    expect(arm.quaternion.w).toBe(1)
  })

  it('keeps spinning parts moving', () => {
    const { motion } = setup()
    expect(motion.update({ '0': { spin: 90 } }, {}, 1, 0.1)).toBe(true)
  })

  it('turns a part around its joint origin, given in model coordinates', () => {
    const { root, arm, gripper, world } = setup()
    const jointed = new PartMotion(
      (key) => ({ '0': arm, '0/0': gripper })[key],
      () => root.updateMatrixWorld(true),
      () => root,
    )
    // Gripper hinge at x = 1.5 (the arm's far face): a quarter turn swings the gripper around it.
    jointed.update({ '0/0': { angle: 90 } }, { '0/0': { pivot: [1.5, 0, 0] } }, 1, 0)
    const position = world(gripper)
    expect(position.x).toBeCloseTo(1.5)
    expect(position.z).toBeCloseTo(-0.5)
    // A new origin is read again, from the rest pose.
    jointed.update({ '0/0': { angle: 90 } }, { '0/0': { pivot: [2, 0, 0] } }, 1, 0)
    expect(world(gripper).x).toBeCloseTo(2)
    expect(world(gripper).z).toBeCloseTo(0)
  })

  it('turns a part around a vector axis given in model coordinates', () => {
    const { root, arm, gripper, world } = setup()
    // The model is rotated: a model-frame axis must not be read in the parent's frame.
    root.rotation.x = Math.PI / 2
    const jointed = new PartMotion(
      (key) => ({ '0': arm, '0/0': gripper })[key],
      () => root.updateMatrixWorld(true),
      () => root,
    )
    // Hinge on the model's z axis through x = 1.5.
    jointed.update({ '0/0': { angle: 90 } }, { '0/0': { pivot: [1.5, 0, 0], axis: [0, 0, 1] } }, 1, 0)
    const position = root.worldToLocal(world(gripper))
    expect(position.x).toBeCloseTo(1.5)
    expect(position.y).toBeCloseTo(0.5)
    expect(position.z).toBeCloseTo(0)
    expect(
      jointed
        .jointOf('0/0')
        ?.axis.toArray()
        .map((value) => Math.round(value)),
    ).toEqual([0, 0, 1])
  })

  it('moves along a vector axis', () => {
    const { root, arm } = setup()
    const jointed = new PartMotion(
      (key) => ({ '0': arm })[key],
      () => root.updateMatrixWorld(true),
      () => root,
    )
    jointed.update({ '0': { move: 50 } }, { '0': { axis: [0.6, 0.8, 0] } }, 2, 0)
    expect(arm.position.x).toBeCloseTo(0.6)
    expect(arm.position.y).toBeCloseTo(0.8)
  })

  it('clamps the bound angle to the angle limits', () => {
    const { arm, motion } = setup()
    motion.update({ '0': { angle: 120 } }, { '0': { limits: [-45, 45] } }, 1, 0)
    // A quarter turn would make w = cos(45°); 45° makes w = cos(22.5°).
    expect(arm.quaternion.w).toBeCloseTo(Math.cos(Math.PI / 8))
  })
})
