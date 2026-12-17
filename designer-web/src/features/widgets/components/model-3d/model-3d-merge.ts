import { Box3, InstancedMesh, Matrix4, Mesh, SkinnedMesh, type BufferGeometry, type Material, type Object3D } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** What merging changed: meshes taken out of the scene, the merged meshes that replace them, and model-local bounds of merged parts. */
export interface MergeResult {
  removed: Mesh[]
  added: Mesh[]
  bounds: Map<string, Box3>
}

/** A mesh's own material, before any look replaced it (looks clone materials). */
export type MaterialOf = (mesh: Mesh) => Mesh['material']

/** Meshes that can be merged: plain meshes with one untextured material without vertex colours. */
function mergeable(object: Object3D, materialOf: MaterialOf): object is Mesh {
  if (!(object instanceof Mesh) || object instanceof InstancedMesh || object instanceof SkinnedMesh) return false
  const own = materialOf(object)
  if (Array.isArray(own)) return false
  const material = own as Material & { map?: unknown; vertexColors?: boolean }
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

/** Meshes below a part merged into one mesh per material (`merged`, in the part's frame, not attached yet). */
export interface UnitMerge {
  sources: Mesh[]
  merged: Mesh[]
}

export interface UnitMergeOptions {
  /** Objects left out with everything below them (parts jointed in from elsewhere). */
  skip?: (object: Object3D) => boolean
  materialOf?: MaterialOf
}

/** Merges the visible plain meshes below `unit` by material; materials used once stay as they are. */
export function mergeUnit(unit: Object3D, { skip, materialOf = (mesh) => mesh.material }: UnitMergeOptions = {}) {
  const meshes: Mesh[] = []
  const collect = (object: Object3D) => {
    for (const child of object.children) {
      if (skip?.(child)) continue
      if (mergeable(child, materialOf) && child.visible) meshes.push(child)
      collect(child)
    }
  }
  collect(unit)
  const result: UnitMerge = { sources: [], merged: [] }
  if (meshes.length < 2) return result
  const toUnit = new Matrix4().copy(unit.matrixWorld).invert()
  const byMaterial = new Map<Material, Mesh[]>()
  for (const mesh of meshes) {
    const material = materialOf(mesh) as Material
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
    result.sources.push(...group)
    result.merged.push(merged)
  }
  return result
}

/** Records model-local bounds of each removed mesh on itself and its ancestor parts before detachment. */
function recordMergedBounds(
  mesh: Mesh,
  model: Object3D,
  toModel: Matrix4,
  keyOf: (object: Object3D) => string | undefined,
  bounds: Map<string, Box3>,
) {
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
  const geomBox = mesh.geometry.boundingBox
  if (!geomBox || geomBox.isEmpty()) return
  const localBox = geomBox.clone().applyMatrix4(new Matrix4().multiplyMatrices(toModel, mesh.matrixWorld))
  for (let current: Object3D | null = mesh; current && current !== model; current = current.parent) {
    const key = keyOf(current)
    if (!key) continue
    const existing = bounds.get(key)
    if (existing) existing.union(localBox)
    else bounds.set(key, localBox.clone())
  }
}

/** Merges the meshes below `unit` into one mesh per material, children of `unit`, in place of them. */
function mergeInto(
  unit: Object3D,
  model: Object3D,
  toModel: Matrix4,
  keyOf: (object: Object3D) => string | undefined,
  result: MergeResult,
) {
  const { sources, merged } = mergeUnit(unit)
  for (const mesh of sources) {
    recordMergedBounds(mesh, model, toModel, keyOf, result.bounds)
    mesh.removeFromParent()
    result.removed.push(mesh)
  }
  for (const mesh of merged) {
    unit.add(mesh)
    result.added.push(mesh)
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
  const result: MergeResult = { removed: [], added: [], bounds: new Map() }
  model.updateMatrixWorld(true)
  const toModel = new Matrix4().copy(model.matrixWorld).invert()
  const visit = (object: Object3D) => {
    const key = keyOf(object)
    if (key !== undefined && !hasActiveBelow(key)) {
      mergeInto(object, model, toModel, keyOf, result)
      return
    }
    for (const child of [...object.children]) visit(child)
  }
  for (const child of [...model.children]) visit(child)
  return result
}
