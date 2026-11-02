import { describe, expect, it } from 'vitest'
import {
  nextObjectId,
  objectBoundValues,
  objectSelectionKey,
  objectsExtent,
  parseObjectBindingProperty,
  readObjects,
  selectedObjectId,
  withObject,
} from './model-3d-objects.utils'

describe('model 3D scene objects', () => {
  it('keeps valid objects with defaults and drops broken ones', () => {
    const objects = readObjects([
      { id: 'o1', kind: 'box', size: [1, 2, 3], color: '#f00' },
      { id: 'o2', kind: 'conveyor', size: [4, 1, 1] },
      { id: 'o3', kind: 'model' },
      { id: 'o1', kind: 'sphere' },
      { id: 'X', kind: 'box' },
      { id: 'o4', kind: 'cone' },
    ])
    expect(objects.map((object) => object.id)).toEqual(['o1', 'o2'])
    expect(objects[0]).toEqual({
      id: 'o1',
      kind: 'box',
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      size: [1, 2, 3],
      color: '#f00',
    })
    expect(objects[1].conveyor).toMatchObject({ itemShape: 'box', speed: 0.6, spacing: 0.8 })
  })

  it('adds, changes and removes objects', () => {
    let objects = withObject([], nextObjectId([]), { kind: 'sphere', size: [0.5, 0.5, 0.5] })
    objects = withObject(objects, nextObjectId(objects), { kind: 'model', url: '/uploads/pump.glb', format: 'glb' })
    expect(objects.map((object) => object.id)).toEqual(['o1', 'o2'])
    objects = withObject(objects, 'o1', { position: [1, 2, 3] })
    expect(objects[0].position).toEqual([1, 2, 3])
    expect(withObject(objects, 'o1', null).map((object) => object.id)).toEqual(['o2'])
  })

  it('measures the objects that frame a scene without a model', () => {
    expect(objectsExtent([])).toBeUndefined()
    const extent = objectsExtent(
      readObjects([
        { id: 'o1', kind: 'box', position: [-4, 1, 0], size: [2, 2, 2] },
        { id: 'o2', kind: 'conveyor', position: [4, 0, 1], size: [3, 0.8, 1] },
        { id: 'o3', kind: 'model', url: '/uploads/robot.glb', position: [0, 0, -3] },
      ]),
    )
    // x -5..5.5, y 0..2, z -3..2.5.
    expect(extent).toEqual({ center: [0.25, 1, -0.25], size: 10.5, radius: 6.01 })
  })

  it('reads object bindings and selection keys', () => {
    expect(parseObjectBindingProperty('obj_o2_speed')).toEqual({ id: 'o2', property: 'speed' })
    expect(parseObjectBindingProperty('part_0_color')).toBeUndefined()
    expect(
      objectBoundValues({ obj_o1_speed: '0.5', obj_o1_visible: 'false', obj_o2_color: '#0f0', obj_o2_blink: 1 }),
    ).toEqual({
      o1: { speed: 0.5, visible: false },
      o2: { color: '#0f0', blink: true },
    })
    expect(selectedObjectId(objectSelectionKey('o3'))).toBe('o3')
    expect(selectedObjectId('0/1')).toBeUndefined()
  })
})
