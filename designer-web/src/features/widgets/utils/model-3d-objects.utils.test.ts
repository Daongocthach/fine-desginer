import { describe, expect, it } from 'vitest'
import {
  nextObjectId,
  objectBoundValues,
  objectIdOfBinding,
  objectSelectionKey,
  objectsExtent,
  parseObjectBindingProperty,
  parseSignalBindingProperty,
  readObjects,
  selectedObjectId,
  viewObjects,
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

  it('reads valid signals, ports and equipment on models and drops malformed entries', () => {
    const objects = readObjects([
      {
        id: 'o1',
        kind: 'model',
        url: '/uploads/tank.glb',
        equipment: {
          kind: 'tank',
          params: { diameter: 2, head: 'dished', ladder: true, badNaN: Number.NaN, badObj: { a: 1 }, badNull: null },
        },
        signals: [
          { key: 'level', part: 'Liquid', kind: 'level', pivot: [0, 0.2, 0], note: 'Fill' },
          { key: 'door', part: 'Door', kind: 'angle', axis: 'y', limits: [0, 90], pivot: 'bad', note: 123 },
          { key: 'red', part: 'LampRed', kind: 'light', color: '#ef4444', axis: 'bad', limits: [1, Number.NaN] },
          { key: 'level', part: 'Duplicate', kind: 'level' },
          { key: 'color', part: 'Reserved', kind: 'light' },
          { key: 'visible', part: 'Reserved', kind: 'light' },
          { key: 'blink', part: 'Reserved', kind: 'light' },
          { key: 'speed', part: 'Reserved', kind: 'spin' },
          { key: 'BadKey', part: 'Upper', kind: 'spin' },
          { key: 'has_underscore', part: 'Under', kind: 'spin' },
          { key: 'badkind', part: 'Part', kind: 'explode' },
          { key: 'nopart', part: 42, kind: 'spin' },
          null,
        ],
        ports: [
          { name: 'inlet', at: [0, 1, 0], dir: [1, 0, 0] },
          { name: 123, at: [1, 0, 0], dir: [-1, 0, 0] },
          { name: 'missingDir', at: [0, 0, 0] },
          { name: 'badAt', at: [0, Number.NaN, 0], dir: [0, 1, 0] },
          { name: 'short', at: [0, 0], dir: [0, 1, 0] },
          'invalid',
        ],
      },
      {
        id: 'o2',
        kind: 'model',
        url: '/uploads/pipe.glb',
        equipment: { kind: '' },
        signals: 'not-an-array',
        ports: 'not-an-array',
      },
      {
        id: 'o3',
        kind: 'model',
        url: '/uploads/valve.glb',
        equipment: { kind: 'valve', params: ['not', 'a', 'record'] },
      },
      {
        id: 'o4',
        kind: 'box',
        equipment: { kind: 'tank', params: {} },
        signals: [{ key: 'level', part: 'Liquid', kind: 'level' }],
        ports: [{ name: 'a', at: [0, 0, 0], dir: [1, 0, 0] }],
      },
    ])

    expect(objects[0].equipment).toEqual({ kind: 'tank', params: { diameter: 2, head: 'dished', ladder: true } })
    expect(objects[0].signals).toEqual([
      { key: 'level', part: 'Liquid', kind: 'level', pivot: [0, 0.2, 0], note: 'Fill' },
      { key: 'door', part: 'Door', kind: 'angle', axis: 'y', limits: [0, 90], pivot: [0, 0, 0], note: '' },
      { key: 'red', part: 'LampRed', kind: 'light', color: '#ef4444', pivot: [0, 0, 0], note: '' },
    ])
    expect(objects[0].ports).toEqual([
      { name: 'inlet', at: [0, 1, 0], dir: [1, 0, 0] },
      { name: '', at: [1, 0, 0], dir: [-1, 0, 0] },
    ])
    expect(objects[1].equipment).toBeUndefined()
    expect(objects[1].signals).toBeUndefined()
    expect(objects[1].ports).toBeUndefined()
    expect(objects[2].equipment).toEqual({ kind: 'valve', params: {} })
    expect(objects[3].equipment).toBeUndefined()
    expect(objects[3].signals).toBeUndefined()
    expect(objects[3].ports).toBeUndefined()
  })

  it('reads object bindings, signal bindings and selection keys', () => {
    expect(parseObjectBindingProperty('obj_o2_speed')).toEqual({ id: 'o2', property: 'speed' })
    expect(parseObjectBindingProperty('part_0_color')).toBeUndefined()
    expect(parseSignalBindingProperty('obj_o1_level')).toEqual({ id: 'o1', key: 'level' })
    expect(parseSignalBindingProperty('obj_pump2_rotor1')).toEqual({ id: 'pump2', key: 'rotor1' })
    expect(parseSignalBindingProperty('obj_o1_color')).toBeUndefined()
    expect(parseSignalBindingProperty('obj_o1_visible')).toBeUndefined()
    expect(parseSignalBindingProperty('obj_o1_blink')).toBeUndefined()
    expect(parseSignalBindingProperty('obj_o1_speed')).toBeUndefined()
    expect(parseSignalBindingProperty('obj_o1_Upper')).toBeUndefined()
    expect(parseSignalBindingProperty('obj_o1_two_parts')).toBeUndefined()
    expect(parseSignalBindingProperty('part_0_color')).toBeUndefined()
    expect(parseSignalBindingProperty(undefined)).toBeUndefined()
    expect(objectIdOfBinding('obj_o1_color')).toBe('o1')
    expect(objectIdOfBinding('obj_o1_level')).toBe('o1')
    expect(objectIdOfBinding('part_0_color')).toBeUndefined()
    expect(
      objectBoundValues({
        obj_o1_speed: '0.5',
        obj_o1_visible: 'false',
        obj_o1_level: 75,
        obj_o1_rotor: true,
        obj_o2_color: '#0f0',
        obj_o2_blink: 1,
        obj_o2_red: 'on',
        obj_o2_empty: null,
        ignored_key: 123,
      }),
    ).toEqual({
      o1: { speed: 0.5, visible: false, signals: { level: 75, rotor: true } },
      o2: { color: '#0f0', blink: true, signals: { red: 'on' } },
    })
    expect(selectedObjectId(objectSelectionKey('o3'))).toBe('o3')
    expect(selectedObjectId('0/1')).toBeUndefined()
  })

  it('resolves model URLs and rests conveyors only when requested', () => {
    const objects = readObjects([
      { id: 'o1', kind: 'model', url: '/uploads/pump.glb', format: 'glb' },
      { id: 'o2', kind: 'conveyor', size: [4, 1, 1], conveyor: { speed: 1.5, spacing: 0.8 } },
      { id: 'o3', kind: 'box', size: [1, 1, 1] },
    ])
    const resolve = (url: string) => `https://cdn.local${url}`

    const active = viewObjects(objects, resolve, false)
    expect(active[0].url).toBe('https://cdn.local/uploads/pump.glb')
    expect(active[1].conveyor?.speed).toBe(1.5)
    expect(active[2]).toBe(objects[2])

    const rested = viewObjects(objects, resolve, true)
    expect(rested[0].url).toBe('https://cdn.local/uploads/pump.glb')
    expect(rested[1].conveyor?.speed).toBe(0)
    expect(objects[1].conveyor?.speed).toBe(1.5)
  })
})
