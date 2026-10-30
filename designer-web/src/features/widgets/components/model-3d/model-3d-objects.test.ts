import { InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { readObjects } from '../../utils/model-3d-objects.utils'
import { objectTransform, SceneObjects } from './model-3d-objects'

const config = readObjects([
  { id: 'o1', kind: 'box', size: [1, 1, 1], position: [2, 0.5, 0], rotation: [0, 90, 0] },
  {
    id: 'o2',
    kind: 'conveyor',
    size: [4, 1, 1],
    conveyor: { speed: 1, spacing: 1, itemShape: 'box', itemSize: [0.2, 0.2, 0.2] },
  },
])

function itemX(objects: SceneObjects, index: number) {
  const items = objects.object('o2')!.children.find((child) => child instanceof InstancedMesh) as InstancedMesh
  const matrix = new Matrix4()
  items.getMatrixAt(index, matrix)
  return new Vector3().setFromMatrixPosition(matrix).x
}

describe('SceneObjects', () => {
  it('builds objects where their config places them and rebuilds only changed ones', () => {
    const objects = new SceneObjects(vi.fn())
    objects.set(config)
    const box = objects.object('o1')!
    expect(box.position.toArray()).toEqual([2, 0.5, 0])
    expect(objectTransform(box).rotation[1]).toBeCloseTo(90)
    const conveyor = objects.object('o2')
    objects.set([{ ...config[0], position: [0, 0.5, 0] }, config[1]])
    expect(objects.object('o1')).not.toBe(box)
    expect(objects.object('o2')).toBe(conveyor)
    objects.set([config[1]])
    expect(objects.object('o1')).toBeUndefined()
  })

  it('moves conveyor items at the bound speed and stops at 0', () => {
    const objects = new SceneObjects(vi.fn())
    objects.set(config)
    const start = itemX(objects, 0)
    objects.update(1000)
    expect(objects.update(1100)).toBe(true)
    expect(itemX(objects, 0)).toBeCloseTo(start + 0.1)
    objects.setValues({ o2: { speed: 0 } })
    objects.update(1200)
    expect(objects.update(1300)).toBe(false)
  })

  it('applies bound colour and visibility over the built materials', () => {
    const objects = new SceneObjects(vi.fn())
    objects.set(config)
    objects.setValues({ o1: { color: '#ff0000' }, o2: { visible: false } })
    const mesh = objects.object('o1')!.children[0].children[0] as Mesh
    expect((mesh.material as MeshStandardMaterial).color.getHexString()).toBe('ff0000')
    expect(objects.object('o2')!.visible).toBe(false)
    objects.setValues({})
    expect((mesh.material as MeshStandardMaterial).color.getHexString()).not.toBe('ff0000')
  })
})
