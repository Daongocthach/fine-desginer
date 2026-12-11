import type { Camera, Object3D, Scene } from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Model3DObject, Model3DObjectChange, Model3DVector } from '../../types'
import { selectedObjectId } from '../../utils/model-3d-objects.utils'
import { ObjectGizmo, type GizmoMode } from './model-3d-gizmo'
import { ObjectDrag, snapValue } from './model-3d-object-drag'
import { objectChange, type SceneObjects } from './model-3d-objects'
import { snapToPorts, type PortHolder } from './model-3d-ports'

export interface ObjectEditingOptions {
  camera: Camera
  canvas: HTMLElement
  scene: Scene
  orbit?: OrbitControls
  objects: SceneObjects
  /** Part or object under a client position (nearest wins), with its distance from the camera. */
  pickAt: (clientX: number, clientY: number) => { key: string; distance?: number } | null
  /** Grid cell positions snap to. */
  snapStep: () => number
  render: () => void
  onChange: (changes: Model3DObjectChange[]) => void
  onGrab?: (id: string) => void
}

/**
 * Editing scene objects in the designer: the move/rotate/scale gizmo on the
 * selected object and dragging objects (the selection they are in) across
 * the floor. Both end in `onChange` with the objects' new transforms.
 */
export class ObjectEditing {
  private readonly gizmo: ObjectGizmo
  private readonly drag: ObjectDrag
  private target: { id: string | null; mode: GizmoMode } = { id: null, mode: 'translate' }
  private configs: Model3DObject[] = []
  private selected: readonly string[] = []
  private dragEnabled = true

  constructor(private readonly options: ObjectEditingOptions) {
    const { camera, canvas, scene, orbit, objects, render } = options
    this.gizmo = new ObjectGizmo(camera, canvas, scene, orbit, render, (roots) => this.commit(roots))
    this.drag = new ObjectDrag({
      camera,
      canvas,
      orbit,
      objectAt: (x, y) => {
        const pick = options.pickAt(x, y)
        const id = selectedObjectId(pick?.key)
        const root = id ? objects.object(id) : undefined
        return id && root ? { id, root, distance: pick?.distance ?? 0 } : null
      },
      group: (id) => {
        const ids = this.selected.map(selectedObjectId).filter((item): item is string => Boolean(item))
        return (ids.includes(id) ? ids : [id]).flatMap((item) => objects.object(item) ?? [])
      },
      blocked: () => !this.dragEnabled || this.gizmo.engaged,
      snapStep: options.snapStep,
      adjust: (root, position, free) => {
        if (free) return
        const holder = (config: Model3DObject): PortHolder[] => {
          const object = objects.object(config.id)
          return object && config.ports?.length ? [{ root: object, ports: config.ports }] : []
        }
        const moving = this.configs.find((config) => config.id === root.userData.objectId)
        if (!moving?.ports?.length) return
        const reach = Math.max(options.snapStep() * 2, 0.1)
        const snapped = snapToPorts(holder(moving)[0] ?? { root, ports: [] }, this.configs.flatMap(holder), position, reach)
        if (snapped) position.copy(snapped)
      },
      grabbed: (id) => options.onGrab?.(id),
      changed: render,
      commit: (roots) => this.commit(roots),
    })
  }

  /** A gizmo or floor drag owns the pointer: no click. */
  get busy(): boolean {
    return this.gizmo.busy || this.drag.busy
  }

  /** Object configs changed (rebuilt objects get the gizmo back). */
  setConfigs(configs: Model3DObject[]) {
    this.configs = configs
    this.setGizmo(this.target.id, this.target.mode)
  }

  /** Puts the move/rotate/scale handles on an object (`null`: none). */
  setGizmo(id: string | null, mode: GizmoMode) {
    this.target = { id, mode }
    this.gizmo.attach(id ? this.options.objects.object(id) : undefined, mode)
    this.options.render()
  }

  /** Selected parts/objects: a drag moves the selected objects together. */
  setSelection(keys: readonly string[]) {
    this.selected = keys
  }

  /** Whether presses on scene objects drag them (off while picking a joint origin). */
  setDragEnabled(enabled: boolean) {
    this.dragEnabled = enabled
  }

  /** Floor point (y = 0, snapped to the grid) under a client position: where a dropped component lands. */
  floorPointAt(clientX: number, clientY: number): Model3DVector | null {
    const point = this.drag.floorPoint(clientX, clientY)
    if (!point) return null
    const step = this.options.snapStep()
    return [snapValue(point.x, step), 0, snapValue(point.z, step)]
  }

  dispose() {
    this.gizmo.dispose()
    this.drag.dispose()
  }

  /** The objects' new places (and sizes, from their scale) go back to the config. */
  private commit(roots: Object3D[]) {
    const changes = roots.flatMap((root) => {
      const config = this.configs.find((object) => object.id === root.userData.objectId)
      return config ? [{ id: config.id, change: objectChange(config, root) }] : []
    })
    if (changes.length) this.options.onChange(changes)
  }
}
