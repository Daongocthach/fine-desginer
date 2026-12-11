import { describe, expect, it } from 'vitest'
import { equipmentObject, readLibraryItem } from './model-3d-equipment.utils'

describe('model-3d-equipment.utils', () => {
  it('reads valid basic object and equipment drag payloads', () => {
    expect(readLibraryItem(JSON.stringify({ type: 'object', kind: 'box' }))).toEqual({ type: 'object', kind: 'box' })
    expect(readLibraryItem(JSON.stringify({ type: 'object', kind: 'conveyor' }))).toEqual({
      type: 'object',
      kind: 'conveyor',
    })
    expect(readLibraryItem(JSON.stringify({ type: 'equipment', kind: 'robot_arm' }))).toEqual({
      type: 'equipment',
      kind: 'robot_arm',
    })
    expect(readLibraryItem(JSON.stringify({ type: 'equipment', kind: 'pump2' }))).toEqual({
      type: 'equipment',
      kind: 'pump2',
    })
  })

  it('rejects malformed or invalid drag payloads', () => {
    expect(readLibraryItem('')).toBeUndefined()
    expect(readLibraryItem('{bad json')).toBeUndefined()
    expect(readLibraryItem('null')).toBeUndefined()
    expect(readLibraryItem('{}')).toBeUndefined()
    expect(readLibraryItem(JSON.stringify({ type: 'object', kind: 'model' }))).toBeUndefined()
    expect(readLibraryItem(JSON.stringify({ type: 'object', kind: 'cone' }))).toBeUndefined()
    expect(readLibraryItem(JSON.stringify({ type: 'equipment', kind: 'Tank' }))).toBeUndefined()
    expect(readLibraryItem(JSON.stringify({ type: 'equipment', kind: '1tank' }))).toBeUndefined()
    expect(readLibraryItem(JSON.stringify({ type: 'equipment', kind: 'tank-1' }))).toBeUndefined()
    expect(readLibraryItem(JSON.stringify({ type: 'equipment', kind: `a${'b'.repeat(40)}` }))).toBeUndefined()
    expect(readLibraryItem(JSON.stringify({ type: 'unknown', kind: 'box' }))).toBeUndefined()
  })

  it('builds scene object fields from generated equipment metadata', () => {
    expect(
      equipmentObject({
        url: '/uploads/tank.glb',
        name: 'Tank',
        reused: false,
        size: [2, 3, 2],
        parts: ['Body', 'Liquid'],
        kind: 'tank',
        params: { diameter: 2 },
        signals: [{ key: 'level', part: 'Liquid', kind: 'level', pivot: [0, 0, 0], note: '' }],
        ports: [{ name: 'inlet', at: [0, 1, 0], dir: [1, 0, 0] }],
      }),
    ).toEqual({
      url: '/uploads/tank.glb',
      format: 'glb',
      size: [1, 1, 1],
      equipment: { kind: 'tank', params: { diameter: 2 } },
      signals: [{ key: 'level', part: 'Liquid', kind: 'level', pivot: [0, 0, 0], note: '' }],
      ports: [{ name: 'inlet', at: [0, 1, 0], dir: [1, 0, 0] }],
    })
  })
})
