import { BoxGeometry, Group, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { ModelRig } from './model-3d-joints'

/** Loader root with a base and an arm side by side (flat CAD assembly), the arm made of one box. */
function setup() {
  const root = new Group()
  const base = new Mesh(new BoxGeometry(1, 1, 1))
  base.name = 'base'
  const arm = new Group()
  arm.name = 'arm'
  arm.position.set(3, 0, 0)
  const link = new Mesh(new BoxGeometry(1, 1, 1))
  arm.add(link)
  root.add(base, arm)
  root.updateMatrixWorld(true)
  const rig = new ModelRig()
  const tree = rig.load(root)
  return { root, base, arm, link, rig, tree }
}

describe('ModelRig', () => {
  it('indexes parts by their file path', () => {
    const { rig, tree, link } = setup()
    expect(tree.map((part) => [part.key, part.name, part.children.length])).toEqual([
      ['0', 'base', 0],
      ['1', 'arm', 1],
    ])
    expect(rig.object('1/0')).toBe(link)
  })

  it('hangs a part under its parent joint in place, and undoes it', () => {
    const { rig, base, arm, root } = setup()
    const beforeChange = vi.fn()
    expect(rig.link({ '1': { parent: '0' } }, beforeChange)).toBe(true)
    expect(beforeChange).toHaveBeenCalledOnce()
    expect(arm.parent).toBe(base)
    root.updateMatrixWorld(true)
    expect(arm.getWorldPosition(new Vector3()).x).toBeCloseTo(3)
    // Same links: nothing to do; keys still point at the same objects.
    expect(rig.link({ '1': { parent: '0' } }, beforeChange)).toBe(false)
    expect(rig.object('1')).toBe(arm)
    rig.link({}, beforeChange)
    expect(arm.parent).toBe(root)
    expect(arm.position.toArray()).toEqual([3, 0, 0])
  })

  it('ignores a link that would loop', () => {
    const { rig, arm, root } = setup()
    rig.link({ '1': { parent: '1/0' } }, () => undefined)
    expect(arm.parent).toBe(root)
  })

  it('picks the part under the pointer with the hit in model coordinates', () => {
    const { rig, root } = setup()
    root.position.set(10, 0, 0) // the scene centres the model; picks stay in model coordinates
    root.updateMatrixWorld(true)
    const camera = new PerspectiveCamera(45, 1, 0.1, 100)
    camera.position.set(13, 0, 10)
    camera.lookAt(13, 0, 0)
    camera.updateMatrixWorld(true)
    const canvas = document.createElement('div')
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect
    const pick = rig.pick(50, 50, canvas, camera)
    expect(pick?.key).toBe('1/0')
    expect(pick?.point).toEqual([3, 0, 0.5])
    expect(rig.pick(1, 1, canvas, camera)).toBeNull()
  })

  it('marks the joint origin of the shown part', () => {
    const { rig } = setup()
    rig.showJoint('1/0', { pivot: [3.5, 0, 0], axis: 'z' })
    expect(rig.updateMarker(2, () => undefined)).toBe(true)
    expect(rig.marker.visible).toBe(true)
    rig.showJoint(null, undefined)
    expect(rig.updateMarker(2, () => undefined)).toBe(false)
  })
})
