import type { Mesh, Object3D } from 'three'
import type { Model3DPartStyle, Model3DPartValues } from '../../types'
import { hasActivePartBelow } from '../../utils/model-3d.utils'
import { mergeUnit, type MaterialOf } from './model-3d-merge'

/** Layer of meshes drawn by a merged proxy: the camera skips it, part picking still hits it. */
export const PICK_LAYER = 1

interface ProxyUnit {
  /** Ids of the meshes the unit was merged from, to notice when they change. */
  signature: string
  sources: Mesh[]
  merged: Mesh[]
}

export interface DrawProxyHooks {
  /** A merged mesh joined the scene / left it (the scene tracks the materials of its meshes). */
  added: (mesh: Mesh) => void
  removed: (mesh: Mesh) => void
  materialOf: MaterialOf
}

/** Parts the designer draws on their own: styled, jointed (both ends) or driven by values. */
export function proxyActiveKeys(
  parts: Record<string, Model3DPartStyle>,
  values: Record<string, Model3DPartValues>,
): Set<string> {
  const keys = new Set(Object.keys(values))
  for (const [key, style] of Object.entries(parts)) {
    keys.add(key)
    if (style.parent) keys.add(style.parent)
  }
  return keys
}

function isProxy(object: Object3D) {
  return object.userData.drawProxy === true
}

/** No-op raycast: clicks go through a proxy to the original meshes on the pick layer. */
function noRaycast() {}

/**
 * Designer counterpart of `mergeStaticMeshes`: below every part with no
 * active part under it, the meshes are drawn by one merged mesh per material
 * (far fewer draw calls for large CAD assemblies) while the original meshes
 * stay in place on the pick layer, so the part tree, clicks, highlights and
 * round-face fitting keep working on single parts. Units are re-merged only
 * when the parts active in them change.
 */
export class DrawProxies {
  private readonly units = new Map<Object3D, ProxyUnit>()

  constructor(private readonly hooks: DrawProxyHooks) {}

  /**
   * Merges the units of `model` for the `active` part keys (styled, driven,
   * jointed) and undoes the units that are no longer wanted. Returns whether
   * anything changed.
   */
  update(model: Object3D, keyOf: (object: Object3D) => string | undefined, active: ReadonlySet<string>): boolean {
    const activeKeys = [...active]
    // Parts jointed in from elsewhere are active and drawn on their own.
    const skip = (object: Object3D) => {
      if (isProxy(object)) return true
      const key = keyOf(object)
      return key !== undefined && active.has(key)
    }
    const wanted: Object3D[] = []
    const visit = (object: Object3D) => {
      if (isProxy(object)) return
      const key = keyOf(object)
      if (key !== undefined && !hasActivePartBelow(activeKeys, key)) {
        wanted.push(object)
        visitSkipped(object)
        return
      }
      for (const child of object.children) visit(child)
    }
    const visitSkipped = (unit: Object3D) => {
      for (const child of unit.children) {
        if (isProxy(child)) continue
        if (skip(child)) visit(child)
        else visitSkipped(child)
      }
    }
    for (const child of model.children) visit(child)

    let changed = false
    const keep = new Set(wanted)
    for (const unit of [...this.units.keys()])
      if (!keep.has(unit)) {
        this.drop(unit)
        changed = true
      }
    model.updateMatrixWorld(true)
    for (const unit of wanted) {
      const signature = meshSignature(unit, skip)
      const current = this.units.get(unit)
      if (current?.signature === signature) continue
      if (current) this.drop(unit)
      const { sources, merged } = mergeUnit(unit, { skip, materialOf: this.hooks.materialOf })
      for (const mesh of merged) {
        mesh.userData.drawProxy = true
        mesh.raycast = noRaycast
        unit.add(mesh)
        this.hooks.added(mesh)
      }
      for (const mesh of sources) {
        mesh.layers.set(PICK_LAYER)
        // Frees the GPU copy only: the vertices stay for picking and come back if drawn again.
        mesh.geometry.dispose()
      }
      this.units.set(unit, { signature, sources, merged })
      changed = true
    }
    return changed
  }

  /** Undoes every unit: the original meshes are drawn again. */
  clear() {
    for (const unit of [...this.units.keys()]) this.drop(unit)
  }

  /** Forgets the units (the model they belong to was disposed with its merged meshes). */
  forget() {
    this.units.clear()
  }

  private drop(unit: Object3D) {
    const current = this.units.get(unit)
    if (!current) return
    for (const mesh of current.merged) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      this.hooks.removed(mesh)
    }
    for (const mesh of current.sources) mesh.layers.set(0)
    this.units.delete(unit)
  }
}

/** Ids of the visible meshes below `unit` a merge would take, skipped subtrees left out. */
function meshSignature(unit: Object3D, skip: (object: Object3D) => boolean): string {
  const ids: number[] = []
  const collect = (object: Object3D) => {
    for (const child of object.children) {
      if (skip(child)) continue
      if ((child as Mesh).isMesh && child.visible) ids.push(child.id)
      collect(child)
    }
  }
  collect(unit)
  return ids.join(',')
}
