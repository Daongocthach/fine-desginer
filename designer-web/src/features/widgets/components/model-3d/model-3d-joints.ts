import {
  ArrowHelper,
  Group,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Raycaster,
  SphereGeometry,
  Vector2,
  Vector3,
  type Camera,
  type Material,
  type Object3D,
} from 'three'
import type { Model3DPart, Model3DPartStyle, Model3DPick } from '../../types'
import { fitCylinderAt } from './model-3d-cylinder-fit'
import { jointAxis, jointPivot } from './model-3d-motion'
import { roundPoint } from '../../utils/model-3d.utils'

const JOINT_COLOR = 0xef4444
const AXIS_COLOR = 0x2563eb

interface RestPose {
  parent: Object3D
  position: Vector3
  quaternion: Quaternion
  scale: Vector3
}

/**
 * Skeleton of a loaded model: part keys (child index paths of the file tree,
 * fixed at load so joint links do not renumber them), joint links that hang a
 * part under another one, picking a part with the mouse and the marker of the
 * selected joint (origin and axis).
 */
export class ModelRig {
  private readonly objects = new Map<string, Object3D>()
  private readonly keys = new Map<Object3D, string>()
  /** File parent and local pose of every linked part, to undo the link exactly. */
  private readonly linked = new Map<Object3D, RestPose>()
  private linkSignature = ''
  private model?: Object3D
  private readonly raycaster = new Raycaster()
  /** Joint marker: a dot at the origin and an arrow along the axis, drawn over the model. */
  readonly marker = new Group()
  private readonly dot: Mesh
  private readonly arrow = new ArrowHelper(new Vector3(0, 1, 0), new Vector3(), 1, AXIS_COLOR)
  private joint?: { key: string; style?: Model3DPartStyle }

  constructor() {
    this.dot = new Mesh(new SphereGeometry(1, 16, 12), new MeshBasicMaterial({ color: JOINT_COLOR }))
    this.marker.add(this.dot, this.arrow)
    this.marker.traverse((object) => {
      object.renderOrder = 999
      const material = (object as Mesh).material as Material | undefined
      if (material) {
        material.depthTest = false
        material.transparent = true
      }
    })
    this.marker.visible = false
    // Meshes drawn by a merged proxy sit on another layer; picking still reaches them.
    this.raycaster.layers.enableAll()
  }

  /** Indexes a new model and returns its part tree. The loader's own root is not a part; its children are. */
  load(model: Object3D): Model3DPart[] {
    this.clear()
    this.model = model
    const walk = (object: Object3D, key: string): Model3DPart => {
      this.objects.set(key, object)
      this.keys.set(object, key)
      return {
        key,
        name: object.name || (object instanceof Mesh ? 'Mesh' : 'Group'),
        isMesh: object instanceof Mesh,
        children: object.children.map((child, index) => walk(child, `${key}/${index}`)),
      }
    }
    return model instanceof Mesh ? [walk(model, '0')] : model.children.map((child, index) => walk(child, String(index)))
  }

  clear() {
    this.objects.clear()
    this.keys.clear()
    this.linked.clear()
    this.linkSignature = ''
    this.model = undefined
    this.joint = undefined
    this.marker.visible = false
  }

  object(key: string): Object3D | undefined {
    return this.objects.get(key)
  }

  /** Part key of an object of the loaded file tree. */
  keyOf(object: Object3D): string | undefined {
    return this.keys.get(object)
  }

  /** All indexed parts as `(key, nodeName)` pairs (for resolving unique node names). */
  entries(): Array<{ key: string; name: string }> {
    return [...this.objects.entries()].map(([key, object]) => ({ key, name: object.name }))
  }

  /**
   * Hangs parts under the part they are jointed to (`style.parent`), keeping
   * where they are in the world, and puts unlinked parts back in the file
   * tree. Returns whether the hierarchy changed; `beforeChange` runs first so
   * the motion can put driven parts back at rest.
   */
  link(parts: Record<string, Model3DPartStyle>, beforeChange: () => void): boolean {
    const links = Object.entries(parts)
      .filter(([key, style]) => style.parent && this.objects.has(key) && this.objects.has(style.parent))
      .map(([key, style]) => [key, style.parent as string] as const)
      .sort(([a], [b]) => a.localeCompare(b))
    const signature = JSON.stringify(links)
    if (signature === this.linkSignature) return false
    beforeChange()
    this.linkSignature = signature
    for (const [object, rest] of this.linked) {
      rest.parent.add(object)
      object.position.copy(rest.position)
      object.quaternion.copy(rest.quaternion)
      object.scale.copy(rest.scale)
    }
    this.linked.clear()
    for (const [key, parentKey] of links) {
      const object = this.objects.get(key)!
      const parent = this.objects.get(parentKey)!
      if (!object.parent || isInside(parent, object)) continue // a loop: the link is ignored
      this.linked.set(object, {
        parent: object.parent,
        position: object.position.clone(),
        quaternion: object.quaternion.clone(),
        scale: object.scale.clone(),
      })
      parent.attach(object)
    }
    return true
  }

  /**
   * Visible part under a canvas point (client coordinates), with the hit in
   * model coordinates and, with `fitCylinder`, the round face under it.
   */
  pick(clientX: number, clientY: number, canvas: HTMLElement, camera: Camera, fitCylinder = false): Model3DPick | null {
    if (!this.model) return null
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return null
    const pointer = new Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    )
    this.raycaster.setFromCamera(pointer, camera)
    for (const hit of this.raycaster.intersectObject(this.model, true)) {
      if (!(hit.object instanceof Mesh) || !isShown(hit.object)) continue
      let object: Object3D | null = hit.object
      while (object && !this.keys.has(object)) object = object.parent
      const key = object ? this.keys.get(object) : undefined
      if (!key) continue
      const point = this.model.worldToLocal(hit.point.clone())
      const pick: Model3DPick = { key, point: roundPoint(point.toArray()), distance: hit.distance }
      if (fitCylinder) {
        const toModel = this.model.matrixWorld.clone().invert().multiply(hit.object.matrixWorld)
        pick.cylinder = hit.faceIndex == null ? null : fitCylinderAt(hit.object.geometry, hit.faceIndex, toModel, point)
      }
      return pick
    }
    return null
  }

  /** Shows the joint marker of one part (`null` hides it). */
  showJoint(key: string | null, style: Model3DPartStyle | undefined) {
    this.joint = key ? { key, style } : undefined
  }

  /**
   * Places the marker on the shown joint; `driven` is the joint origin and
   * axis the motion uses (parent frame) when the part is moving, read at rest.
   * Returns whether shown.
   */
  updateMarker(size: number, driven: (key: string) => { pivot: Vector3; axis: Vector3 } | undefined): boolean {
    const object = this.joint && this.objects.get(this.joint.key)
    const parent = object?.parent
    const style = this.joint?.style
    const joint = object && (driven(this.joint!.key) ?? restJoint(object, style?.pivot, style?.axis, this.model))
    if (!object || !parent || !joint) {
      this.marker.visible = false
      return false
    }
    parent.updateWorldMatrix(true, false)
    const origin = parent.localToWorld(joint.pivot.clone())
    const direction = joint.axis.clone().transformDirection(parent.matrixWorld)
    this.marker.visible = true
    this.dot.position.copy(origin)
    this.dot.scale.setScalar(size * 0.012)
    this.arrow.position.copy(origin).addScaledVector(direction, -size * 0.2)
    this.arrow.setDirection(direction)
    this.arrow.setLength(size * 0.4, size * 0.04, size * 0.02)
    return true
  }

  dispose() {
    this.dot.geometry.dispose()
    ;(this.dot.material as Material).dispose()
    this.arrow.dispose()
  }
}

/** Joint of a part that is not driven (so it is at rest). */
function restJoint(
  object: Object3D,
  pivot: Model3DPartStyle['pivot'],
  axis: Model3DPartStyle['axis'],
  model: Object3D | undefined,
) {
  const point = jointPivot(object, pivot, model)
  return point && { pivot: point, axis: jointAxis(object, axis, model) }
}

function isInside(object: Object3D, ancestor: Object3D) {
  for (let current: Object3D | null = object; current; current = current.parent) if (current === ancestor) return true
  return false
}

function isShown(object: Object3D) {
  for (let current: Object3D | null = object; current; current = current.parent) if (!current.visible) return false
  return true
}
