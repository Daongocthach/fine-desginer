import type { Camera, Object3D, Scene } from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { TransformControls } from 'three/addons/controls/TransformControls.js'

export type GizmoMode = 'translate' | 'rotate' | 'scale'

/**
 * Move, rotate and scale handles on one scene object in the designer. Orbit
 * pauses while a handle is dragged; `onCommit` runs when the drag ends (the
 * object's root then holds the new transform, scale included).
 */
export class ObjectGizmo {
  private readonly controls: TransformControls
  /** When the last drag ended: the click that ends a drag must not pick. */
  private endedAt = 0

  constructor(
    camera: Camera,
    element: HTMLElement,
    private readonly scene: Scene,
    orbit: OrbitControls | undefined,
    onChange: () => void,
    private readonly onCommit: (objects: Object3D[]) => void,
  ) {
    this.controls = new TransformControls(camera, element)
    this.controls.addEventListener('change', onChange)
    this.controls.addEventListener('dragging-changed', (event) => {
      if (orbit) orbit.enabled = !event.value
      if (!event.value) this.endedAt = performance.now()
    })
    this.controls.addEventListener('mouseUp', () => {
      if (this.controls.object) this.onCommit([this.controls.object])
    })
    scene.add(this.controls.getHelper())
  }

  attach(object: Object3D | undefined, mode: GizmoMode) {
    if (!object) {
      this.controls.detach()
      return
    }
    if (this.controls.object !== object) this.controls.attach(object)
    this.controls.setMode(mode)
  }

  /** A handle is under the pointer or dragged: presses belong to the gizmo. */
  get engaged(): boolean {
    return this.controls.dragging || (Boolean(this.controls.object) && this.controls.axis !== null)
  }

  /** True while dragging and right after: the pointer-up of a drag is no click. */
  get busy(): boolean {
    return this.controls.dragging || performance.now() - this.endedAt < 250
  }

  dispose() {
    this.controls.detach()
    this.scene.remove(this.controls.getHelper())
    this.controls.dispose()
  }
}
