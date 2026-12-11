import {
  BoxGeometry,
  CylinderGeometry,
  Euler,
  Group,
  InstancedMesh,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Raycaster,
  SphereGeometry,
  Vector2,
  Vector3,
  type Camera,
  type Material,
  type Object3D,
} from 'three'
import { paintFallbackColor } from '@/common/utils/color-paint.utils'
import type { Model3DObject, Model3DObjectValues, Model3DVector } from '../../types'
import { DEFAULT_BLINK_COLOR, DEFAULT_BLINK_PERIOD_MS } from '../../utils/model-3d.utils'
import { disposeObject, loadModelFile } from './model-3d-loaders'
import { applyLook, updateBlinking, type BlinkingMaterial, type PartLook } from './model-3d-looks'
import { ObjectSignals } from './model-3d-object-signals'

const PRIMITIVE_COLOR = '#94a3b8'
const FRAME_COLOR = '#64748b'
const BELT_COLOR = '#1f2937'
const ITEM_COLOR = '#f59e0b'

interface Conveyor {
  items: InstancedMesh
  length: number
  top: number
  config: NonNullable<Model3DObject['conveyor']>
}

interface Entry {
  config: Model3DObject
  /** Serialised config: a changed object is rebuilt. */
  signature: string
  root: Group
  /** Meshes a colour, opacity or glow applies to (a conveyor's frame, not its belt and items). */
  lookTarget: Object3D
  originals: Map<Mesh, Material | Material[]>
  conveyor?: Conveyor
  /** Tag-driven parts of a generated model, once it is loaded. */
  signals?: ObjectSignals
}

/** Transform an object's root takes from its config (models are scaled by `size`). */
function place(root: Object3D, config: Model3DObject) {
  root.position.set(...config.position)
  root.rotation.set(...(config.rotation.map((degrees) => MathUtils.degToRad(degrees)) as Model3DVector))
  if (config.kind === 'model') root.scale.set(...config.size)
}

function material(color: string) {
  return new MeshStandardMaterial({ color: paintFallbackColor(color), metalness: 0.15, roughness: 0.6 })
}

/** Belt, side rails and legs of a conveyor along local X, standing on y = 0, plus its items. */
function buildConveyor(config: Model3DObject, root: Group, frame: Group): Conveyor {
  const [length, height, width] = config.size
  const settings = config.conveyor!
  const beltThickness = Math.min(height * 0.15, width * 0.2)
  const top = height
  const belt = new Mesh(new BoxGeometry(length, beltThickness, width), material(settings.beltColor ?? BELT_COLOR))
  belt.position.y = top - beltThickness / 2
  root.add(belt)
  const railWidth = width * 0.08
  for (const side of [-1, 1]) {
    const rail = new Mesh(
      new BoxGeometry(length, beltThickness * 1.6, railWidth),
      material(config.color ?? FRAME_COLOR),
    )
    rail.position.set(0, top - beltThickness * 0.5, side * (width / 2 + railWidth / 2))
    frame.add(rail)
    for (const end of [-1, 1]) {
      const leg = new Mesh(
        new BoxGeometry(railWidth, top - beltThickness, railWidth),
        material(config.color ?? FRAME_COLOR),
      )
      leg.position.set(end * (length / 2 - railWidth), (top - beltThickness) / 2, side * (width / 2 + railWidth / 2))
      frame.add(leg)
    }
  }
  const [itemWidth, itemHeight, itemDepth] = settings.itemSize
  const geometry =
    settings.itemShape === 'cylinder'
      ? new CylinderGeometry(itemWidth / 2, itemWidth / 2, itemHeight, 24)
      : new BoxGeometry(itemWidth, itemHeight, itemDepth)
  const count = Math.max(1, Math.ceil(length / settings.spacing) + 1)
  const items = new InstancedMesh(geometry, material(settings.itemColor ?? ITEM_COLOR), count)
  root.add(items)
  return { items, length, top: top + itemHeight / 2, config: settings }
}

const itemMatrix = new Matrix4()
const itemPosition = new Vector3()
const itemQuaternion = new Quaternion()
const itemScale = new Vector3()

/** Items `travel` model units along the conveyor; those past its ends are hidden. */
function moveItems(conveyor: Conveyor, travel: number) {
  const { items, length, top, config } = conveyor
  const offset = ((travel % config.spacing) + config.spacing) % config.spacing
  for (let index = 0; index < items.count; index++) {
    const x = -length / 2 + offset + index * config.spacing
    const shown = x <= length / 2
    itemPosition.set(x, top, 0)
    itemScale.setScalar(shown ? 1 : 0)
    items.setMatrixAt(index, itemMatrix.compose(itemPosition, itemQuaternion, itemScale))
  }
  items.instanceMatrix.needsUpdate = true
}

/**
 * Objects added to a MODEL_3D scene next to the model (primitives, other
 * models, conveyors), driven by `obj_<id>_*` tags: colour, visibility, glow
 * and conveyor speed. Objects are rebuilt only when their config changes.
 */
export class SceneObjects {
  readonly root = new Group()
  private readonly entries = new Map<string, Entry>()
  private values: Record<string, Model3DObjectValues> = {}
  private readonly overrides: Material[] = []
  private readonly blinking: BlinkingMaterial[] = []
  /** Distance each conveyor's items have travelled. */
  private readonly travel = new Map<string, number>()
  private readonly raycaster = new Raycaster()
  private lastTime = 0
  private disposed = false

  /** `changed` asks for a render; `loaded`: a model object finished loading (labels follow its size). */
  constructor(
    private readonly changed: () => void,
    private readonly loaded: () => void = () => undefined,
  ) {}

  set(objects: readonly Model3DObject[]) {
    const wanted = new Map(objects.map((object) => [object.id, object]))
    for (const [id, entry] of this.entries) {
      const config = wanted.get(id)
      if (config && JSON.stringify(config) === entry.signature) continue
      this.remove(id)
    }
    for (const config of objects) if (!this.entries.has(config.id)) this.create(config)
    this.applyValues()
  }

  setValues(values: Record<string, Model3DObjectValues>) {
    this.values = values
    this.applyValues()
  }

  /** Moves conveyor items and glows; returns whether anything keeps moving. */
  update(time: number): boolean {
    const delta = this.lastTime ? Math.min((time - this.lastTime) / 1000, 0.1) : 0
    this.lastTime = time
    let moving = this.blinking.length > 0
    if (this.blinking.length) updateBlinking(this.blinking, time)
    for (const [id, entry] of this.entries) {
      if (entry.signals && entry.root.visible && entry.signals.advance(this.values[id]?.signals, delta)) moving = true
      if (!entry.conveyor || entry.root.visible === false) continue
      const speed = this.values[id]?.speed ?? entry.conveyor.config.speed
      if (!speed) continue
      const travel = (this.travel.get(id) ?? 0) + speed * delta
      this.travel.set(id, travel)
      moveItems(entry.conveyor, travel)
      moving = true
    }
    if (!moving) this.lastTime = 0
    return moving
  }

  /** Nearest object under a canvas point, with its distance from the camera. */
  pick(clientX: number, clientY: number, canvas: HTMLElement, camera: Camera): { id: string; distance: number } | null {
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height || !this.entries.size) return null
    const pointer = new Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    )
    this.raycaster.setFromCamera(pointer, camera)
    for (const hit of this.raycaster.intersectObject(this.root, true)) {
      let object: Object3D | null = hit.object
      while (object && object.parent !== this.root) object = object.parent
      const id = object?.userData.objectId as string | undefined
      if (id && object?.visible !== false) return { id, distance: hit.distance }
    }
    return null
  }

  object(id: string): Object3D | undefined {
    return this.entries.get(id)?.root
  }

  dispose() {
    this.disposed = true
    for (const id of [...this.entries.keys()]) this.remove(id)
  }

  private create(config: Model3DObject) {
    const root = new Group()
    root.userData.objectId = config.id
    root.name = config.name ?? config.id
    place(root, config)
    const frame = new Group()
    root.add(frame)
    const entry: Entry = {
      config,
      signature: JSON.stringify(config),
      root,
      lookTarget: config.kind === 'conveyor' ? frame : root,
      originals: new Map(),
    }
    const color = config.color ?? PRIMITIVE_COLOR
    if (config.kind === 'box') frame.add(new Mesh(new BoxGeometry(...config.size), material(color)))
    if (config.kind === 'cylinder')
      frame.add(
        new Mesh(new CylinderGeometry(config.size[0] / 2, config.size[0] / 2, config.size[1], 32), material(color)),
      )
    if (config.kind === 'sphere') frame.add(new Mesh(new SphereGeometry(config.size[0] / 2, 32, 16), material(color)))
    if (config.kind === 'conveyor') {
      entry.conveyor = buildConveyor(config, root, frame)
      moveItems(entry.conveyor, this.travel.get(config.id) ?? 0)
    }
    if (config.kind === 'model' && config.url) {
      loadModelFile(config.url, config.format ?? 'glb', root.name)
        .then((model) => {
          if (this.disposed || this.entries.get(config.id) !== entry) return disposeObject(model)
          frame.add(model)
          if (config.signals?.length) entry.signals = new ObjectSignals(model, config.signals)
          this.remember(entry)
          this.applyValues()
          this.loaded()
        })
        .catch(() => undefined)
    }
    this.remember(entry)
    this.entries.set(config.id, entry)
    this.root.add(root)
  }

  /** Materials of an object as built, to undo looks. */
  private remember(entry: Entry) {
    entry.lookTarget.traverse((child) => {
      if (child instanceof Mesh && !entry.originals.has(child)) entry.originals.set(child, child.material)
    })
  }

  private remove(id: string) {
    const entry = this.entries.get(id)
    if (!entry) return
    this.restore()
    entry.root.removeFromParent()
    disposeObject(entry.root)
    this.entries.delete(id)
  }

  private restore() {
    for (const entry of this.entries.values()) for (const [mesh, original] of entry.originals) mesh.material = original
    this.overrides.splice(0).forEach((item) => item.dispose())
    this.blinking.length = 0
  }

  /** Visibility, then colour, opacity and glow over the built materials. */
  private applyValues() {
    this.restore()
    for (const [id, entry] of this.entries) {
      const bound = this.values[id] ?? {}
      entry.root.visible = bound.visible !== false
      const look: PartLook = {}
      if (bound.color) look.color = bound.color
      if (entry.config.opacity !== undefined) look.opacity = entry.config.opacity
      if (bound.blink) look.blink = { color: DEFAULT_BLINK_COLOR, periodMs: DEFAULT_BLINK_PERIOD_MS }
      if (Object.keys(look).length) applyLook(entry.lookTarget, look, this.overrides, this.blinking)
      entry.signals?.apply(bound.signals, this.overrides)
    }
    this.changed()
  }
}

/** Transform of an object root, back in config terms (rotation in degrees). */
export function objectTransform(root: Object3D): { position: Model3DVector; rotation: Model3DVector } {
  const round = (value: number) => Number(value.toFixed(4))
  const euler = new Euler().setFromQuaternion(root.quaternion, 'XYZ')
  return {
    position: root.position.toArray().map(round) as Model3DVector,
    rotation: [euler.x, euler.y, euler.z].map((radians) => round(MathUtils.radToDeg(radians))) as Model3DVector,
  }
}

/** New place of an object after a gizmo drag; its size takes the gizmo's scale (models keep it as their scale). */
export function objectChange(config: Model3DObject, root: Object3D) {
  const scale = root.scale.toArray()
  const round = (value: number) => Number(value.toPrecision(6))
  const size = (config.kind === 'model' ? scale : config.size.map((value, axis) => value * scale[axis])).map(
    round,
  ) as Model3DVector
  return { ...objectTransform(root), size }
}
