import { InstancedMesh, Matrix4, Mesh, SkinnedMesh, type BufferGeometry, type Material, type Object3D } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** What merging changed: meshes taken out of the scene and the merged meshes that replace them. */
export interface MergeResult {
  removed: Mesh[]
  added: Mesh[]
}

/** Meshes that can be merged: plain meshes with one untextured material without vertex colours. */
function mergeable(object: Object3D): object is Mesh {
  if (!(object instanceof Mesh) || object instanceof InstancedMesh || object instanceof SkinnedMesh) return false
  if (Array.isArray(object.material)) return false
  const material = object.material as Material & { map?: unknown; vertexColors?: boolean }
  return !material.map && !material.vertexColors && Boolean(object.geometry.getAttribute('position'))
}

/** Position and normal only (what an untextured material draws), indexed, in `unit`'s frame. */
function prepared(mesh: Mesh, toUnit: Matrix4): BufferGeometry {
  const geometry = mesh.geometry.clone()
  for (const name of Object.keys(geometry.attributes))
    if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name)
  geometry.morphAttributes = {}
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
  if (!geometry.index) geometry.setIndex([...Array(geometry.getAttribute('position').count).keys()])
  geometry.clearGroups()
  return geometry.applyMatrix4(toUnit)
}

/** Merges the meshes below `unit` into one mesh per material, children of `unit`. */
function mergeInto(unit: Object3D, result: MergeResult) {
  const meshes: Mesh[] = []
  unit.traverse((object) => {
    if (object !== unit && mergeable(object) && object.visible) meshes.push(object)
  })
  if (meshes.length < 2) return
  const toUnit = new Matrix4().copy(unit.matrixWorld).invert()
  const byMaterial = new Map<Material, Mesh[]>()
  for (const mesh of meshes) {
    const material = mesh.material as Material
    byMaterial.set(material, [...(byMaterial.get(material) ?? []), mesh])
  }
  for (const [material, group] of byMaterial) {
    if (group.length < 2) continue
    const geometries = group.map((mesh) => prepared(mesh, new Matrix4().multiplyMatrices(toUnit, mesh.matrixWorld)))
    const geometry = mergeGeometries(geometries, false)
    geometries.forEach((item) => item.dispose())
    if (!geometry) continue
    const merged = new Mesh(geometry, material)
    merged.name = ''
    for (const mesh of group) {
      mesh.removeFromParent()
      result.removed.push(mesh)
    }
    unit.add(merged)
    result.added.push(merged)
  }
}

/**
 * Fewer draw calls for large models at runtime: below every part that has
 * no active part under it (`isActive`: styled, bound, labelled, clickable),
 * all plain meshes are merged into one mesh per material. Active parts keep
 * their own meshes, so tags, labels and clicks still reach them; merged
 * meshes hang under the part they came from, so its motion and look apply.
 */
export function mergeStaticMeshes(
  model: Object3D,
  keyOf: (object: Object3D) => string | undefined,
  hasActiveBelow: (key: string) => boolean,
): MergeResult {
  const result: MergeResult = { removed: [], added: [] }
  model.updateMatrixWorld(true)
  const visit = (object: Object3D) => {
    const key = keyOf(object)
    if (key !== undefined && !hasActiveBelow(key)) {
      mergeInto(object, result)
      return
    }
    for (const child of [...object.children]) visit(child)
  }
  for (const child of [...model.children]) visit(child)
  return result
}
