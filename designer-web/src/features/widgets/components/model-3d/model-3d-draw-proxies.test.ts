import { BoxGeometry, Camera, Group, Mesh, MeshStandardMaterial, Raycaster, Vector3, type Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { DrawProxies, PICK_LAYER, proxyActiveKeys } from './model-3d-draw-proxies'

/** Model with two assemblies ("0/0", "0/1") of three steel boxes each, keyed like the viewer's rig. */
function model() {
  const steel = new MeshStandardMaterial({ color: '#888888' })
  const root = new Group()
  const machine = new Group()
  root.add(machine)
  for (let index = 0; index < 2; index++) {
    const assembly = new Group()
    assembly.position.x = index * 3
    for (let part = 0; part < 3; part++) {
      const mesh = new Mesh(new BoxGeometry(1, 1, 1), steel)
      mesh.position.set(0, part * 1.5, 0)
      assembly.add(mesh)
    }
    machine.add(assembly)
  }
  const keys = new Map<Object3D, string>()
  const objects = new Map<string, Object3D>()
  const walk = (object: Object3D, key: string) => {
    keys.set(object, key)
    objects.set(key, object)
    object.children.forEach((child, index) => walk(child, `${key}/${index}`))
  }
  root.children.forEach((child, index) => walk(child, String(index)))
  return { root, keyOf: (object: Object3D) => keys.get(object), at: (key: string) => objects.get(key)! }
}

function proxies() {
  const tracked = new Set<Mesh>()
  const draw = new DrawProxies({
    added: (mesh) => tracked.add(mesh),
    removed: (mesh) => tracked.delete(mesh),
    materialOf: (mesh) => mesh.material,
  })
  return { draw, tracked }
}

/** Meshes the camera draws (layer 0). */
function drawn(root: Object3D) {
  const meshes: Mesh[] = []
  root.traverse((object) => {
    if (object instanceof Mesh && object.layers.test(new Camera().layers)) meshes.push(object)
  })
  return meshes
}

describe('DrawProxies', () => {
  it('draws a static model with one mesh and keeps the originals on the pick layer', () => {
    const { root, keyOf, at } = model()
    const { draw, tracked } = proxies()
    expect(draw.update(root, keyOf, new Set())).toBe(true)
    expect(drawn(root)).toHaveLength(1)
    expect(tracked.size).toBe(1)
    const original = at('0/0/0') as Mesh
    expect(original.parent).toBe(at('0/0'))
    expect(original.layers.isEnabled(PICK_LAYER)).toBe(true)
    expect(original.layers.isEnabled(0)).toBe(false)
  })

  it('lets clicks through the proxy to the original part', () => {
    const { root, keyOf, at } = model()
    const { draw } = proxies()
    draw.update(root, keyOf, new Set())
    const raycaster = new Raycaster(new Vector3(3, 1.5, 10), new Vector3(0, 0, -1))
    raycaster.layers.enableAll()
    const [hit] = raycaster.intersectObject(root, true)
    expect(hit.object).toBe(at('0/1/1'))
  })

  it('splits only the assembly that holds a new active part, and merges it back', () => {
    const { root, keyOf, at } = model()
    const { draw, tracked } = proxies()
    draw.update(root, keyOf, new Set())
    expect(draw.update(root, keyOf, new Set(['0/1/2']))).toBe(true)
    // Assembly 0/0 stays one proxy; 0/1 holds an active part, so its boxes (each a part) draw on their own.
    expect(drawn(root)).toHaveLength(4)
    expect(drawn(root).filter((mesh) => mesh.userData.drawProxy)).toHaveLength(1)
    expect((at('0/1/2') as Mesh).layers.isEnabled(0)).toBe(true)
    expect(draw.update(root, keyOf, new Set(['0/1/2']))).toBe(false)
    draw.update(root, keyOf, new Set())
    expect(drawn(root)).toHaveLength(1)
    expect(tracked.size).toBe(1)
  })

  it('leaves out a part jointed in from another assembly', () => {
    const { root, keyOf, at } = model()
    const { draw } = proxies()
    // 0/1/0 hangs under 0/0 (a skeleton link): 0/0 stays a unit but must not swallow it.
    at('0/0').attach(at('0/1/0'))
    draw.update(root, keyOf, new Set(['0/1/0', '0/0']))
    expect((at('0/1/0') as Mesh).layers.isEnabled(0)).toBe(true)
    draw.clear()
    expect(drawn(root)).toHaveLength(6)
  })
})

describe('proxyActiveKeys', () => {
  it('takes styled parts, both ends of a joint and driven parts', () => {
    const keys = proxyActiveKeys({ '0/1': { color: '#ff0000' }, '0/2': { parent: '0/3' } }, { '0/4': { angle: 10 } })
    expect([...keys].sort()).toEqual(['0/1', '0/2', '0/3', '0/4'])
  })
})
