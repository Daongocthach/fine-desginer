import { Mesh, type Material, type Object3D } from 'three'
import { materialsOf } from './model-3d-loaders'
import { applyLook, updateBlinking, type BlinkingMaterial, type PartLook } from './model-3d-looks'

/**
 * Tracks a model's original materials, cloned look overrides, blinking glow
 * materials and wireframe mode so overrides can be restored and disposed cleanly.
 */
export class ModelMaterials {
  private readonly original = new Map<Mesh, Material | Material[]>()
  private readonly overrides: Material[] = []
  private readonly blinking: BlinkingMaterial[] = []
  private wireframe = false

  /** Records the initial materials of every mesh below `root`. */
  capture(root: Object3D) {
    root.traverse((child) => {
      if (child instanceof Mesh) this.original.set(child, child.material)
    })
  }

  add(mesh: Mesh) {
    this.original.set(mesh, mesh.material)
  }

  remove(mesh: Mesh) {
    this.original.delete(mesh)
  }

  originalOf(mesh: Mesh): Material | Material[] {
    return this.original.get(mesh) ?? mesh.material
  }

  /** Replaces removed static meshes with their merged replacements and disposes old geometries. */
  replaceMerged(removed: readonly Mesh[], added: readonly Mesh[]) {
    for (const mesh of removed) {
      this.original.delete(mesh)
      mesh.geometry.dispose()
    }
    for (const mesh of added) this.original.set(mesh, mesh.material)
  }

  applyLook(object: Object3D, look: PartLook) {
    applyLook(object, look, this.overrides, this.blinking)
  }

  get hasBlinking(): boolean {
    return this.blinking.length > 0
  }

  updateBlinking(now: number) {
    if (this.blinking.length) updateBlinking(this.blinking, now)
  }

  setWireframe(wireframe: boolean, root: Object3D | undefined) {
    this.wireframe = wireframe
    this.applyWireframe(root)
  }

  applyWireframe(root: Object3D | undefined) {
    root?.traverse((object) => {
      if (!(object instanceof Mesh)) return
      for (const material of materialsOf(object)) if ('wireframe' in material) material.wireframe = this.wireframe
    })
  }

  /** Restores original materials on every tracked mesh and disposes cloned overrides. */
  restore() {
    for (const [mesh, material] of this.original) mesh.material = material
    this.overrides.splice(0).forEach((material) => material.dispose())
    this.blinking.length = 0
  }

  /** Restores any active overrides and forgets all tracked meshes. */
  clear() {
    this.restore()
    this.original.clear()
  }
}
