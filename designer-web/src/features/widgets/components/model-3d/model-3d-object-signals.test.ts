import { Group, Mesh, MeshStandardMaterial, BoxGeometry, type Material } from 'three'
import { describe, expect, it } from 'vitest'
import { ObjectSignals, spinRpm } from './model-3d-object-signals'

function model() {
  const root = new Group()
  for (const name of ['Liquid', 'Rotor', 'Red', 'Door']) {
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial({ color: '#333333' }))
    mesh.name = name
    root.add(mesh)
  }
  return root
}

describe('ObjectSignals', () => {
  it('drives level, angle, lamp and spin parts', () => {
    const root = model()
    const signals = new ObjectSignals(root, [
      { key: 'level', part: 'Liquid', kind: 'level', pivot: [0, 0, 0], note: '' },
      { key: 'door', part: 'Door', kind: 'angle', axis: 'y', limits: [0, 90], pivot: [0, 0, 0], note: '' },
      { key: 'red', part: 'Red', kind: 'light', color: '#ff0000', pivot: [0, 0, 0], note: '' },
      { key: 'rotor', part: 'Rotor', kind: 'spin', axis: 'z', pivot: [0, 0, 0], note: '' },
    ])
    const created: Material[] = []
    signals.apply({ level: 25, door: 180, red: true, rotor: true }, created)
    expect(root.getObjectByName('Liquid')!.scale.y).toBeCloseTo(0.25)
    expect(root.getObjectByName('Door')!.rotation.y).toBeCloseTo(Math.PI / 2)
    expect(created).toHaveLength(1)
    expect(signals.advance({ rotor: true }, 0.25)).toBe(true)
    expect(root.getObjectByName('Rotor')!.rotation.z).toBeCloseTo(Math.PI / 2)
    expect(signals.advance({ rotor: false }, 0.25)).toBe(false)
  })

  it('reads spin speeds', () => {
    expect(spinRpm(true)).toBe(60)
    expect(spinRpm('off')).toBe(0)
    expect(spinRpm(120)).toBe(120)
    expect(spinRpm('30')).toBe(30)
  })
})
