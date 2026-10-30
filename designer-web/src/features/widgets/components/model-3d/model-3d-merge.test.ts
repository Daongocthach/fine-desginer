import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, type Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { hasActivePartBelow } from '../../utils/model-3d.utils'
import { mergeStaticMeshes } from './model-3d-merge'

/** Model "0" with two assemblies of three boxes each; returns the keys like the viewer's rig. */
function model() {
  const steel = new MeshStandardMaterial({ color: '#888888' })
  const paint = new MeshStandardMaterial({ color: '#ff0000' })
  const root = new Group()
  const machine = new Group()
  root.add(machine)
  for (let index = 0; index < 2; index++) {
    const assembly = new Group()
    assembly.position.x = index * 3
    assembly.rotation.y = index
    for (let part = 0; part < 3; part++) {
      const mesh = new Mesh(new BoxGeometry(1, 1, 1), part === 2 ? paint : steel)
      mesh.position.set(0, part, 0)
      assembly.add(mesh)
    }
    machine.add(assembly)
  }
  const keys = new Map<Object3D, string>()
  const walk = (object: Object3D, key: string) => {
    keys.set(object, key)
    object.children.forEach((child, index) => walk(child, `${key}/${index}`))
  }
  root.children.forEach((child, index) => walk(child, String(index)))
  return { root, keys }
}

const meshes = (root: Object3D) => {
  let count = 0
  root.traverse((object) => {
    if (object instanceof Mesh) count++
  })
  return count
}

describe('mergeStaticMeshes', () => {
  it('merges each untouched part into one mesh per material, in place', () => {
    const { root, keys } = model()
    const before = new Box3().setFromObject(root, true)
    const { removed, added } = mergeStaticMeshes(
      root,
      (object) => keys.get(object),
      () => false,
    )
    // The whole machine (part "0") is untouched: 6 meshes become steel + paint.
    expect(removed).toHaveLength(6)
    expect(added).toHaveLength(2)
    expect(meshes(root)).toBe(2)
    const after = new Box3().setFromObject(root, true)
    expect(after.min.distanceTo(before.min)).toBeLessThan(1e-6)
    expect(after.max.distanceTo(before.max)).toBeLessThan(1e-6)
  })

  it('keeps the meshes of active parts and merges the parts beside them', () => {
    const { root, keys } = model()
    const active = ['0/1/2']
    mergeStaticMeshes(
      root,
      (object) => keys.get(object),
      (key) => hasActivePartBelow(active, key),
    )
    const [first, second] = root.children[0].children
    // Assembly 0/0 merged (steel + paint); 0/1 holds the active part, so it keeps its 3 meshes.
    expect(meshes(first)).toBe(2)
    expect(meshes(second)).toBe(3)
  })
})
