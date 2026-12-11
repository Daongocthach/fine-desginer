import { describe, expect, it } from 'vitest'
import type { Model3DObject } from '../types'
import {
  alignObjects,
  arrayObject,
  cloneObjects,
  distributeObjects,
  dropToFloor,
  duplicateObjects,
  duplicateOffset,
  pasteObjects,
} from './model-3d-arrange.utils'

const box = (id: string, x: number, width = 1): Model3DObject => ({
  id,
  kind: 'box',
  position: [x, 0.5, 0],
  rotation: [0, 0, 0],
  size: [width, 1, 1],
})

describe('model-3d-arrange', () => {
  it('duplicates beside the selection with new ids', () => {
    const objects = [box('o1', 0), box('o2', 2)]
    const offset = duplicateOffset(objects, ['o1', 'o2'], 0.5)
    expect(offset).toEqual([3.5, 0, 0])
    const result = duplicateObjects(objects, ['o1', 'o2'], offset)
    expect(result.ids).toEqual(['o3', 'o4'])
    expect(result.objects.map((object) => object.position[0])).toEqual([0, 2, 3.5, 5.5])
  })

  it('makes a row of copies', () => {
    const result = arrayObject([box('o1', 0)], 'o1', 4, [2, 1])
    expect(result.ids).toHaveLength(3)
    expect(result.objects.at(-1)?.position).toEqual([6, 0.5, 3])
  })

  it('aligns edges and centres', () => {
    const objects = [box('o1', 0, 2), box('o2', 5, 1)]
    expect(alignObjects(objects, ['o1', 'o2'], 'x', 'min').map((o) => o.position[0])).toEqual([0, -0.5])
    expect(alignObjects(objects, ['o1', 'o2'], 'x', 'max').map((o) => o.position[0])).toEqual([4.5, 5])
    expect(alignObjects(objects, ['o1', 'o2'], 'x', 'center').map((o) => o.position[0])).toEqual([2.25, 2.25])
  })

  it('distributes centres evenly', () => {
    const objects = [box('o1', 0), box('o2', 1), box('o3', 10)]
    expect(distributeObjects(objects, ['o1', 'o2', 'o3'], 'x').map((o) => o.position[0])).toEqual([0, 5, 10])
  })

  it('stands objects on the floor', () => {
    const lifted = { ...box('o1', 0), position: [0, 3, 0] as [number, number, number] }
    expect(dropToFloor([lifted], ['o1'])[0].position[1]).toBe(0.5)
  })

  it('clones and pastes objects into another scene with fresh ids and offset', () => {
    const source = [
      {
        ...box('o1', 1, 2),
        name: 'Tank',
        equipment: { kind: 'tank', params: { diameter: 2 } },
      },
      box('o2', 4, 1),
    ]
    const clipboard = cloneObjects(source, ['o1', 'o2'])
    // Mutating the source after copy does not affect the clipboard snapshot.
    source[0].position[0] = 99
    source[0].equipment!.params.diameter = 9

    const targetScene = [box('o1', -3), box('o2', -1)]
    const offset = duplicateOffset(
      clipboard,
      clipboard.map((item) => item.id),
      0.25,
    )
    const pasted = pasteObjects(targetScene, clipboard, offset)
    expect(pasted.ids).toEqual(['o3', 'o4'])
    expect(pasted.objects).toHaveLength(4)
    expect(pasted.objects[2].id).toBe('o3')
    expect(pasted.objects[2].name).toBe('Tank')
    expect(pasted.objects[2].position[0]).toBeCloseTo(1 + offset[0])
    expect(pasted.objects[3].id).toBe('o4')
    expect(pasted.objects[3].position[0]).toBeCloseTo(4 + offset[0])
  })
})
