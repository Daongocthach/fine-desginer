import { Group } from 'three'
import { describe, expect, it } from 'vitest'
import { snapToPorts } from './model-3d-ports'

describe('snapToPorts', () => {
  it('moves a port onto a facing port within reach', () => {
    const pipe = new Group()
    const pump = new Group()
    pump.position.set(2, 0, 0)
    const moving = { root: pipe, ports: [{ name: 'b', at: [0.5, 0.2, 0] as [number, number, number], dir: [1, 0, 0] as [number, number, number] }] }
    const other = { root: pump, ports: [{ name: 'suction', at: [-0.4, 0.3, 0] as [number, number, number], dir: [-1, 0, 0] as [number, number, number] }] }
    const snapped = snapToPorts(moving, [other], pipe.position.clone().set(1.05, 0, 0), 0.2)
    expect(snapped?.toArray().map((value) => Number(value.toFixed(3)))).toEqual([1.1, 0.1, 0])
    expect(snapToPorts(moving, [other], pipe.position.clone().set(0, 0, 0), 0.2)).toBeNull()
  })

  it('ignores ports that point the same way', () => {
    const a = { root: new Group(), ports: [{ name: 'a', at: [0, 0, 0] as [number, number, number], dir: [1, 0, 0] as [number, number, number] }] }
    const b = { root: new Group(), ports: [{ name: 'b', at: [0.05, 0, 0] as [number, number, number], dir: [1, 0, 0] as [number, number, number] }] }
    expect(snapToPorts(a, [b], a.root.position.clone(), 0.2)).toBeNull()
  })
})
