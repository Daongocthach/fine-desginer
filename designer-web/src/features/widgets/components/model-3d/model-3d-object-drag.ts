import { Plane, Raycaster, Vector2, Vector3, type Camera, type Object3D } from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'

/** A press that moves further than this (pixels) starts a drag; less is a click. */
const DRAG_SLOP = 4

export interface ObjectDragHost {
  camera: Camera
  canvas: HTMLElement
  orbit?: OrbitControls
  /** Scene object under a client position (nearer than any model part) and the hit's distance from the camera, or `null`. */
  objectAt: (clientX: number, clientY: number) => { id: string; root: Object3D; distance: number } | null
  /** Roots that move with the grabbed object (the selection it is in), the grabbed one included. */
  group: (id: string) => Object3D[]
  /** Whether presses go to the gizmo (a handle is hovered or dragged), or dragging is off. */
  blocked: () => boolean
  /** Grid cell the floor position snaps to (model units). */
  snapStep: () => number
  /** Final say on the grabbed root's position (port snapping; `free`: Alt held); may change `position`. */
  adjust?: (root: Object3D, position: Vector3, free: boolean) => void
  /** The drag started on this object (select it). */
  grabbed: (id: string) => void
  changed: () => void
  /** The drag ended: these roots hold their new place. */
  commit: (roots: Object3D[]) => void
}

interface Press {
  pointerId: number
  x: number
  y: number
  id: string
  root: Object3D
  roots: Object3D[]
  /** Where each root started. */
  starts: Vector3[]
  /** Floor point under the press, on the plane through the grabbed root. */
  anchor: Vector3
  dragging: boolean
}

export function snapValue(value: number, step: number): number {
  return step > 0 ? Number((Math.round(value / step) * step).toFixed(6)) : value
}

/**
 * Drags scene objects on the floor: press on an object and move it across
 * the horizontal plane through it. Snaps to the grid (Alt: free), Shift locks
 * the drag to the X or Z axis it mostly moves along; the selected objects it
 * is part of move along. Orbit pauses while an object is pressed.
 */
export class ObjectDrag {
  private press?: Press
  private readonly raycaster = new Raycaster()
  private readonly plane = new Plane(new Vector3(0, 1, 0), 0)
  private readonly hit = new Vector3()

  constructor(private readonly host: ObjectDragHost) {
    const { canvas } = host
    // Capture: runs before OrbitControls' own listener on the canvas, so it can pause it.
    canvas.addEventListener('pointerdown', this.down, { capture: true })
    canvas.addEventListener('pointermove', this.move)
    canvas.addEventListener('pointerup', this.up)
    canvas.addEventListener('pointercancel', this.cancel)
  }

  /** True while an object is dragged: the pointer-up is no click. */
  get busy(): boolean {
    return Boolean(this.press?.dragging)
  }

  dispose() {
    const { canvas } = this.host
    canvas.removeEventListener('pointerdown', this.down, { capture: true })
    canvas.removeEventListener('pointermove', this.move)
    canvas.removeEventListener('pointerup', this.up)
    canvas.removeEventListener('pointercancel', this.cancel)
  }

  private readonly down = (event: PointerEvent) => {
    if (event.button !== 0 || this.host.blocked()) return
    const target = this.host.objectAt(event.clientX, event.clientY)
    if (!target) return
    const roots = this.host.group(target.id)
    if (!roots.includes(target.root)) roots.push(target.root)
    // The drag plane is level with the point pressed, so that point stays under the pointer.
    if (!this.aim(event.clientX, event.clientY)) return
    this.plane.constant = -this.raycaster.ray.at(target.distance, this.hit).y
    const anchor = this.floorAt(event.clientX, event.clientY)
    if (!anchor) return
    if (this.host.orbit) this.host.orbit.enabled = false
    this.press = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      id: target.id,
      root: target.root,
      roots,
      starts: roots.map((root) => root.position.clone()),
      anchor: anchor.clone(),
      dragging: false,
    }
  }

  private readonly move = (event: PointerEvent) => {
    const press = this.press
    if (!press || event.pointerId !== press.pointerId || event.buttons === 0) return
    if (!press.dragging) {
      if (Math.hypot(event.clientX - press.x, event.clientY - press.y) <= DRAG_SLOP) return
      press.dragging = true
      this.host.canvas.setPointerCapture?.(event.pointerId)
      this.host.grabbed(press.id)
    }
    const point = this.floorAt(event.clientX, event.clientY)
    if (!point) return
    let dx = point.x - press.anchor.x
    let dz = point.z - press.anchor.z
    if (event.shiftKey) {
      if (Math.abs(dx) >= Math.abs(dz)) dz = 0
      else dx = 0
    }
    const grabbedIndex = press.roots.indexOf(press.root)
    const start = press.starts[grabbedIndex]
    const target = new Vector3(start.x + dx, start.y, start.z + dz)
    if (!event.altKey) {
      const step = this.host.snapStep()
      if (dx !== 0 || !event.shiftKey) target.x = snapValue(target.x, step)
      if (dz !== 0 || !event.shiftKey) target.z = snapValue(target.z, step)
    }
    this.host.adjust?.(press.root, target, event.altKey)
    const offset = target.sub(start)
    press.roots.forEach((root, index) => root.position.copy(press.starts[index]).add(offset))
    this.host.changed()
  }

  private readonly up = (event: PointerEvent) => {
    const press = this.press
    if (!press || event.pointerId !== press.pointerId) return
    this.end()
    if (press.dragging) this.host.commit(press.roots)
  }

  private readonly cancel = () => {
    const press = this.press
    if (!press) return
    this.end()
    press.roots.forEach((root, index) => root.position.copy(press.starts[index]))
    this.host.changed()
  }

  private end() {
    const press = this.press
    if (press?.dragging) this.host.canvas.releasePointerCapture?.(press.pointerId)
    if (this.host.orbit) this.host.orbit.enabled = true
    // Cleared after this event: the scene's click handler still sees `busy`.
    setTimeout(() => {
      if (this.press === press) this.press = undefined
    })
  }

  /** Point of the floor (y = `height`) under a client position, or `undefined` when the ray misses it. */
  floorPoint(clientX: number, clientY: number, height = 0): Vector3 | undefined {
    if (this.press) return undefined
    this.plane.constant = -height
    return this.floorAt(clientX, clientY)?.clone()
  }

  /** Points the raycaster through a client position; `false` when the canvas has no size. */
  private aim(clientX: number, clientY: number): boolean {
    const rect = this.host.canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return false
    const pointer = new Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    )
    this.raycaster.setFromCamera(pointer, this.host.camera)
    return true
  }

  /** Point of the drag plane under a client position, or `undefined` when the ray misses it. */
  private floorAt(clientX: number, clientY: number): Vector3 | undefined {
    if (!this.aim(clientX, clientY)) return undefined
    return this.raycaster.ray.intersectPlane(this.plane, this.hit) ?? undefined
  }
}
