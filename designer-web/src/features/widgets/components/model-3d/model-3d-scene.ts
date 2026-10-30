import {
  AxesHelper,
  Box3,
  BoxHelper,
  DirectionalLight,
  GridHelper,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  Sphere,
  Vector3,
  WebGLRenderer,
  type Material,
  type Object3D,
  type Texture,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js'
import { STLLoader } from 'three/addons/loaders/STLLoader.js'
import type {
  Model3DCamera,
  Model3DFormat,
  Model3DLabel,
  Model3DLabelValues,
  Model3DPart,
  Model3DPartStyle,
  Model3DPartValues,
  Model3DPick,
  Model3DUpAxis,
  Model3DSettings,
  Model3DView,
} from '../../types'
import { ModelRig } from './model-3d-joints'
import { ModelLabels } from './model-3d-labels'
import { applyLook, partLook, updateBlinking, type BlinkingMaterial } from './model-3d-looks'
import { PartMotion } from './model-3d-motion'
import { groundPosition, modelOrientation } from './model-3d-placement'

const VIEW_DIRECTIONS: Record<Model3DView, [number, number, number]> = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  top: [0, 1, 0.0001],
  iso: [1, 0.8, 1],
}

const DEFAULT_MESH_COLOR = 0x8f9bb0
const HIGHLIGHT_COLOR = 0xf59e0b
/** Grid and empty-scene size in model units (metres for converted CAD files). */
const EMPTY_SIZE = 2
/** A press that moves further than this (pixels) is an orbit, not a click. */
const CLICK_SLOP = 4

/** Whether the browser can draw WebGL 2 (old HMI panels and test DOMs cannot). */
export function supportsWebGL(): boolean {
  return typeof window !== 'undefined' && typeof window.WebGL2RenderingContext !== 'undefined'
}

function materialsOf(mesh: Mesh): Material[] {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material]
}

function disposeObject(root: Object3D) {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return
    object.geometry?.dispose()
    for (const material of materialsOf(object)) {
      for (const value of Object.values(material))
        if ((value as Texture | null)?.isTexture) (value as Texture).dispose()
      material.dispose()
    }
  })
}

/** Rounds up to 1, 2 or 5 × 10^n, so the grid has whole-number cells. */
function niceSize(value: number) {
  const power = 10 ** Math.floor(Math.log10(value))
  const step = [1, 2, 5, 10].find((candidate) => candidate * power >= value) ?? 10
  return step * power
}

export interface Model3DSceneOptions {
  /** Orbit, zoom and pan with the mouse/touch. */
  interactive: boolean
  /** Called when the user stops moving the camera. */
  onCameraChange?: (camera: Model3DCamera) => void
  /** Called when the user clicks the model (`null`: empty space). */
  onPick?: (pick: Model3DPick | null) => void
  /** Part under the pointer while hovering is on (`setHoverEnabled`), with the pointer's client position. */
  onHover?: (pick: Model3DPick | null, clientX: number, clientY: number) => void
}

/**
 * Imperative three.js viewer of one MODEL_3D widget: grid, axes, lights, an
 * optional orbit camera and one model. Renders on demand (only while something
 * changes), so idle widgets cost no GPU time.
 */
export class Model3DScene {
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(45, 1, 0.01, 1000)
  private readonly target = new Vector3()
  private readonly controls?: OrbitControls
  private readonly grid = new Group()
  /** Centres the model on the grid (world-space offset). */
  private readonly modelRoot = new Group()
  /** Turns Z-up files to the viewer's Y-up; holds the model. */
  private readonly pivot = new Group()
  private readonly resizeObserver: ResizeObserver
  private readonly originalMaterials = new Map<Mesh, Material | Material[]>()
  private readonly overrideMaterials: Material[] = []
  /** Cloned materials glowing for a bound `blink`; the scene renders every frame while any glows. */
  private readonly blinking: BlinkingMaterial[] = []
  private readonly environment: Texture
  private model?: Object3D
  /** Part keys, joint links, picking and the joint marker. */
  private readonly rig = new ModelRig()
  /** Labels pinned above parts. */
  private readonly labels: ModelLabels
  private labelConfig: Model3DLabel[] = []
  /** Part whose joint marker is shown. */
  private jointKey: string | null = null
  private pressed?: { x: number; y: number }
  /** Clicks also fit the round face under them (joint axis picking). */
  private fitCylinder = false
  /** The pointer reports the part under it (runtime tooltips and clickable parts). */
  private hoverEnabled = false
  private hoverFrame = 0
  private hoverAt?: { x: number; y: number }
  private staticParts: Record<string, Model3DPartStyle> = {}
  private boundParts: Record<string, Model3DPartValues> = {}
  /** Parts turned or moved by bound values. */
  private readonly motion = new PartMotion(
    (key) => this.rig.object(key),
    () => this.scene.updateMatrixWorld(true),
    () => this.model,
  )
  /** A part spins or eases towards a new bound value. */
  private moving = false
  private lastFrameTime = 0
  private highlight?: BoxHelper
  private radius = EMPTY_SIZE / 2
  private modelSize = EMPTY_SIZE
  private gridOffset: Model3DSettings['gridOffset'] = [0, 0, 0]
  private wireframe = false
  private autoRotate = false
  private frame = 0
  private loadToken = 0
  private disposed = false

  constructor(
    private readonly container: HTMLElement,
    private readonly options: Model3DSceneOptions,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    this.renderer.setClearColor(0x000000, 0)
    const canvas = this.renderer.domElement
    canvas.style.display = 'block'
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    container.appendChild(canvas)

    // Soft studio lighting that works offline (no HDR file to download).
    const pmrem = new PMREMGenerator(this.renderer)
    this.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    this.scene.environment = this.environment
    this.scene.add(new HemisphereLight(0xffffff, 0x8d8d8d, 0.8))
    const key = new DirectionalLight(0xffffff, 1.2)
    key.position.set(3, 5, 4)
    this.scene.add(key)

    this.modelRoot.add(this.pivot)
    this.scene.add(this.modelRoot, this.grid, this.rig.marker)
    this.buildGrid(EMPTY_SIZE)

    if (options.interactive) {
      const controls = new OrbitControls(this.camera, canvas)
      controls.enableDamping = true
      controls.dampingFactor = 0.12
      controls.screenSpacePanning = true
      controls.addEventListener('change', () => this.requestRender())
      controls.addEventListener('end', () => options.onCameraChange?.(this.getCamera()))
      this.controls = controls
    }
    canvas.addEventListener('pointerdown', this.handlePointerDown)
    canvas.addEventListener('pointerup', this.handlePointerUp)
    canvas.addEventListener('pointermove', this.handlePointerMove)
    canvas.addEventListener('pointerleave', this.handlePointerLeave)
    this.setView('iso')

    this.labels = new ModelLabels(container)
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    this.resize()
  }

  /** Loads a model, replacing the current one. Resolves with its part tree (empty when superseded). */
  async load(url: string, format: Model3DFormat, name: string): Promise<Model3DPart[]> {
    const token = ++this.loadToken
    let object: Object3D
    if (format === 'stl') {
      const geometry = await new STLLoader().loadAsync(url)
      geometry.computeVertexNormals()
      const color = geometry.hasAttribute('color') ? undefined : DEFAULT_MESH_COLOR
      object = new Mesh(
        geometry,
        new MeshStandardMaterial({ color, vertexColors: color === undefined, metalness: 0.1, roughness: 0.6 }),
      )
      object.name = name
    } else if (format === 'obj') {
      object = await new OBJLoader().loadAsync(url)
    } else {
      object = (await new GLTFLoader().loadAsync(url)).scene
    }
    if (this.disposed || token !== this.loadToken) {
      disposeObject(object)
      return []
    }
    this.clearModel()
    this.model = object
    object.traverse((child) => {
      if (child instanceof Mesh) this.originalMaterials.set(child, child.material)
    })
    this.pivot.add(object)
    const tree = this.rig.load(object)
    this.applyWireframe()
    this.layout()
    return tree
  }

  clearModel() {
    this.setHighlight(null)
    if (this.model) {
      this.restoreMaterials()
      this.pivot.remove(this.model)
      disposeObject(this.model)
      this.model = undefined
    }
    this.originalMaterials.clear()
    this.motion.clear()
    this.labels.clear()
    this.rig.clear()
    this.moving = false
    this.layout()
  }

  setOrientation(axis: Model3DUpAxis, rotation: Model3DSettings['modelRotation']) {
    const orientation = modelOrientation(axis, rotation)
    if (this.pivot.quaternion.angleTo(orientation) < 1e-10) return
    this.pivot.quaternion.copy(orientation)
    this.layout()
  }

  setGroundOffset(offset: Model3DSettings['gridOffset']) {
    this.gridOffset = offset
    this.grid.position.copy(groundPosition(offset, this.modelSize))
    this.requestRender()
  }

  setGridVisible(visible: boolean) {
    this.grid.visible = visible
    this.requestRender()
  }

  setWireframe(wireframe: boolean) {
    this.wireframe = wireframe
    this.applyWireframe()
  }

  setAutoRotate(autoRotate: boolean) {
    this.autoRotate = autoRotate
    if (this.controls) {
      this.controls.autoRotate = autoRotate
      this.controls.autoRotateSpeed = 1.5
    }
    this.requestRender()
  }

  /** Designer overrides (visibility, colour, rotation axis) of the parts. */
  setParts(parts: Record<string, Model3DPartStyle>) {
    this.staticParts = parts
    this.rig.showJoint(this.jointKey, parts[this.jointKey ?? ''])
    this.applyParts()
  }

  /** Shows the joint (origin and axis) of one part; `null` hides it. */
  setJoint(key: string | null) {
    this.jointKey = key
    this.rig.showJoint(key, key ? this.staticParts[key] : undefined)
    this.requestRender()
  }

  /** Whether the next clicks fit the round face under them (`Model3DPick.cylinder`). */
  setFitCylinder(fitCylinder: boolean) {
    this.fitCylinder = fitCylinder
  }

  /** Labels pinned above parts; placed with the parts at rest. */
  setLabels(labels: Model3DLabel[]) {
    this.labelConfig = labels
    if (!this.model) return
    this.motion.rest()
    this.scene.updateMatrixWorld(true)
    this.labels.build(labels, (key) => this.rig.object(key))
    this.applyMotion(0)
  }

  /** Tag-driven label values (value text, colour). */
  setLabelValues(values: Record<string, Model3DLabelValues>) {
    this.labels.setValues(values)
    this.requestRender()
  }

  /** Whether moving the pointer reports the part under it (`onHover`); one pick per frame at most. */
  setHoverEnabled(enabled: boolean) {
    this.hoverEnabled = enabled
    if (!enabled) this.handlePointerLeave()
  }

  /** Tag-driven part values; they win over the designer overrides. */
  setPartValues(values: Record<string, Model3DPartValues>) {
    this.boundParts = values
    this.applyParts()
  }

  /** Visibility and colour (parents apply before children, so a child's colour wins), then motion. */
  private applyParts() {
    this.restoreMaterials()
    if (!this.model) return
    // Joint links first: the motion reads joints at rest in the linked hierarchy.
    this.rig.link(this.staticParts, () => {
      this.motion.rest()
      this.motion.clear()
    })
    this.model.traverse((object) => {
      object.visible = true
    })
    const keys = [...new Set([...Object.keys(this.staticParts), ...Object.keys(this.boundParts)])].sort(
      (a, b) => a.split('/').length - b.split('/').length,
    )
    for (const key of keys) {
      const object = this.rig.object(key)
      if (!object) continue
      const bound = this.boundParts[key] ?? {}
      const visible = bound.visible ?? this.staticParts[key]?.visible
      if (visible === false) object.visible = false
      const look = partLook(this.staticParts[key], bound)
      if (look) applyLook(object, look, this.overrideMaterials, this.blinking)
    }
    this.applyMotion(0)
    this.applyWireframe()
  }

  /** Poses the driven parts after `delta` seconds (see `PartMotion`). */
  private applyMotion(delta: number) {
    this.moving = this.motion.update(this.boundParts, this.staticParts, this.modelSize, delta)
    this.requestRender()
  }

  /** Outlines one part (designer part list); `null` clears it. */
  setHighlight(key: string | null) {
    if (this.highlight) {
      this.scene.remove(this.highlight)
      this.highlight.dispose()
      this.highlight = undefined
    }
    const object = key ? this.rig.object(key) : undefined
    if (object) {
      this.highlight = new BoxHelper(object, HIGHLIGHT_COLOR)
      this.scene.add(this.highlight)
    }
    this.requestRender()
  }

  setView(view: Model3DView) {
    const direction = new Vector3(...VIEW_DIRECTIONS[view]).normalize()
    this.camera.position.copy(this.target).addScaledVector(direction, this.fitDistance())
    this.camera.lookAt(this.target)
    this.syncControls()
  }

  /** Keeps the viewing direction and zooms so the whole model fits. */
  fit() {
    const direction = this.camera.position.clone().sub(this.target)
    if (direction.lengthSq() === 0) direction.set(1, 0.8, 1)
    this.camera.position.copy(this.target).addScaledVector(direction.normalize(), this.fitDistance())
    this.camera.lookAt(this.target)
    this.syncControls()
  }

  getCamera(): Model3DCamera {
    const round = (value: number) => Math.round(value * 10000) / 10000
    const vector = (value: Vector3) => value.toArray().map(round) as [number, number, number]
    return { position: vector(this.camera.position), target: vector(this.target) }
  }

  /** Applies a saved camera, or the iso view when none is saved. */
  setCamera(camera: Model3DCamera | undefined) {
    if (!camera) {
      this.setView('iso')
      return
    }
    this.target.set(...camera.target)
    this.camera.position.set(...camera.position)
    this.camera.lookAt(this.target)
    this.syncControls()
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    this.resizeObserver.disconnect()
    this.controls?.dispose()
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown)
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp)
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove)
    this.renderer.domElement.removeEventListener('pointerleave', this.handlePointerLeave)
    cancelAnimationFrame(this.hoverFrame)
    this.clearModel()
    this.labels.dispose()
    this.rig.dispose()
    this.grid.children.forEach((child) => disposeObject(child))
    this.environment.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  private readonly handlePointerDown = (event: PointerEvent) => {
    this.pressed = event.button === 0 ? { x: event.clientX, y: event.clientY } : undefined
  }

  /** A click (press and release in place) picks a part; a drag orbits. */
  private readonly handlePointerUp = (event: PointerEvent) => {
    const pressed = this.pressed
    this.pressed = undefined
    if (!pressed || Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > CLICK_SLOP) return
    this.scene.updateMatrixWorld(true)
    this.options.onPick?.(
      this.rig.pick(event.clientX, event.clientY, this.renderer.domElement, this.camera, this.fitCylinder),
    )
  }

  private readonly handlePointerMove = (event: PointerEvent) => {
    if (!this.hoverEnabled || this.pressed) return
    this.hoverAt = { x: event.clientX, y: event.clientY }
    if (this.hoverFrame) return
    this.hoverFrame = requestAnimationFrame(() => {
      this.hoverFrame = 0
      const at = this.hoverAt
      if (!at || this.disposed) return
      this.scene.updateMatrixWorld(true)
      this.options.onHover?.(this.rig.pick(at.x, at.y, this.renderer.domElement, this.camera), at.x, at.y)
    })
  }

  private readonly handlePointerLeave = () => {
    this.hoverAt = undefined
    this.options.onHover?.(null, 0, 0)
  }

  private restoreMaterials() {
    for (const [mesh, material] of this.originalMaterials) mesh.material = material
    this.overrideMaterials.splice(0).forEach((material) => material.dispose())
    this.blinking.length = 0
  }

  private applyWireframe() {
    this.model?.traverse((object) => {
      if (!(object instanceof Mesh)) return
      for (const material of materialsOf(object)) if ('wireframe' in material) material.wireframe = this.wireframe
    })
    this.requestRender()
  }

  /** Centres the model on the grid, sizes the grid and camera range to it. */
  private layout() {
    this.modelRoot.position.set(0, 0, 0)
    let size = EMPTY_SIZE
    if (this.model) {
      this.scene.updateMatrixWorld(true)
      const box = new Box3().setFromObject(this.modelRoot)
      if (!box.isEmpty()) {
        const center = box.getCenter(new Vector3())
        // Centre on the grid, standing on it.
        this.modelRoot.position.set(-center.x, -box.min.y, -center.z)
        const sphere = box.getBoundingSphere(new Sphere())
        this.radius = Math.max(sphere.radius, 1e-3)
        size = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, box.max.y - box.min.y)
        this.target.set(0, (box.max.y - box.min.y) / 2, 0)
      }
    } else {
      this.radius = EMPTY_SIZE / 2
      this.target.set(0, 0, 0)
    }
    this.modelSize = size
    this.buildGrid(niceSize(size * 1.5))
    this.setGroundOffset(this.gridOffset)
    this.camera.near = this.radius / 100
    this.camera.far = this.radius * 200
    this.camera.updateProjectionMatrix()
    if (this.controls) {
      this.controls.minDistance = this.radius * 0.05
      this.controls.maxDistance = this.radius * 50
    }
    this.requestRender()
  }

  private buildGrid(size: number) {
    this.grid.children.forEach((child) => disposeObject(child))
    this.grid.clear()
    const grid = new GridHelper(size, 20, 0x64748b, 0x94a3b8)
    const gridMaterial = grid.material as Material
    gridMaterial.transparent = true
    gridMaterial.opacity = 0.45
    const axes = new AxesHelper(size / 10)
    axes.position.y = size / 2000
    this.grid.add(grid, axes)
  }

  private fitDistance() {
    const fov = (this.camera.fov * Math.PI) / 180
    const aspect = Math.max(this.camera.aspect, 0.3)
    const horizontal = 2 * Math.atan(Math.tan(fov / 2) * aspect)
    return (this.radius / Math.sin(Math.min(fov, horizontal) / 2)) * 1.2
  }

  private syncControls() {
    if (this.controls) {
      this.controls.target.copy(this.target)
      this.controls.update()
    }
    this.requestRender()
  }

  private resize() {
    const width = Math.max(1, this.container.clientWidth)
    const height = Math.max(1, this.container.clientHeight)
    this.renderer.setSize(width, height, false)
    this.labels.setSize(width, height)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.requestRender()
  }

  private requestRender() {
    if (this.disposed || this.frame) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.render()
    })
  }

  private render() {
    if (this.disposed) return
    // Damping and auto-rotate keep moving after the input stops.
    const moving = this.controls?.update() ?? false
    if (this.controls) this.target.copy(this.controls.target)
    const now = performance.now()
    const animating = this.moving
    // Frame gaps (hidden tab) are capped so a part does not jump.
    if (animating) this.applyMotion(this.lastFrameTime ? Math.min((now - this.lastFrameTime) / 1000, 0.1) : 0)
    this.lastFrameTime = animating ? now : 0
    if (this.blinking.length) updateBlinking(this.blinking, now)
    this.highlight?.update()
    this.rig.updateMarker(this.modelSize, (key) => this.motion.jointOf(key))
    this.renderer.render(this.scene, this.camera)
    this.labels.render(this.scene, this.camera)
    if (moving || this.moving || this.blinking.length || (this.autoRotate && this.controls)) this.requestRender()
  }
}
