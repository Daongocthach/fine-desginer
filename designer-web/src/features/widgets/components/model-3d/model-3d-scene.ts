import {
  AxesHelper,
  Box3,
  BoxHelper,
  Color,
  DirectionalLight,
  GridHelper,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Quaternion,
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
  Model3DAxis,
  Model3DCamera,
  Model3DFormat,
  Model3DPart,
  Model3DPartStyle,
  Model3DPartValues,
  Model3DUpAxis,
  Model3DSettings,
  Model3DView,
} from '../../types'
import { groundPosition, modelOrientation } from './model-3d-placement'

const VIEW_DIRECTIONS: Record<Model3DView, [number, number, number]> = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  top: [0, 1, 0.0001],
  iso: [1, 0.8, 1],
}

const AXES: Record<Model3DAxis, Vector3> = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) }

/** Pose of a part before any bound rotation, and its centre in the parent's frame. */
interface PartBase {
  object: Object3D
  position: Vector3
  quaternion: Quaternion
  center: Vector3
}

const DEFAULT_MESH_COLOR = 0x8f9bb0
const HIGHLIGHT_COLOR = 0xf59e0b
/** Grid and empty-scene size in model units (metres for converted CAD files). */
const EMPTY_SIZE = 2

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
  private readonly environment: Texture
  private model?: Object3D
  private staticParts: Record<string, Model3DPartStyle> = {}
  private boundParts: Record<string, Model3DPartValues> = {}
  /** Parts turned by a bound angle/spin, by key. */
  private readonly partBases = new Map<string, PartBase>()
  /** Angle each spinning part has turned so far (degrees). */
  private readonly spinAngles = new Map<string, number>()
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
    this.scene.add(this.modelRoot, this.grid)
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
    this.setView('iso')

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
    this.applyWireframe()
    this.layout()
    return this.partTree(object)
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
    this.partBases.clear()
    this.spinAngles.clear()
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
    this.applyParts()
  }

  /** Tag-driven part values; they win over the designer overrides. */
  setPartValues(values: Record<string, Model3DPartValues>) {
    this.boundParts = values
    this.applyParts()
  }

  /** Visibility and colour (parents apply before children, so a child's colour wins), then rotations. */
  private applyParts() {
    this.restoreMaterials()
    if (!this.model) return
    this.model.traverse((object) => {
      object.visible = true
    })
    const keys = [...new Set([...Object.keys(this.staticParts), ...Object.keys(this.boundParts)])].sort(
      (a, b) => a.split('/').length - b.split('/').length,
    )
    for (const key of keys) {
      const object = this.partObject(key)
      if (!object) continue
      const bound = this.boundParts[key] ?? {}
      const visible = bound.visible ?? this.staticParts[key]?.visible
      const colorValue = bound.color ?? this.staticParts[key]?.color
      if (visible === false) object.visible = false
      if (!colorValue) continue
      const color = new Color(colorValue)
      object.traverse((child) => {
        if (!(child instanceof Mesh)) return
        const replaced = materialsOf(child).map((material) => {
          const clone = material.clone() as Material & { color?: Color; wireframe?: boolean }
          clone.color?.copy(color)
          if ('vertexColors' in clone) clone.vertexColors = false
          this.overrideMaterials.push(clone)
          return clone
        })
        child.material = Array.isArray(child.material) ? replaced : replaced[0]
      })
    }
    this.applyRotations(0)
    this.applyWireframe()
  }

  /** Whether a bound spin speed keeps the scene animating. */
  private isSpinning() {
    return Object.values(this.boundParts).some((part) => part.spin !== undefined && part.spin !== 0)
  }

  /**
   * Turns parts by their bound angle plus the spin accumulated over `delta`
   * seconds, around the chosen axis through the part's centre. Parts no longer
   * driven go back to their file pose.
   */
  private applyRotations(delta: number) {
    const active = new Set<string>()
    for (const [key, values] of Object.entries(this.boundParts)) {
      if (values.angle === undefined && !values.spin) continue
      const base = this.partBase(key)
      if (!base) continue
      active.add(key)
      const spun = ((this.spinAngles.get(key) ?? 0) + (values.spin ?? 0) * delta) % 360
      this.spinAngles.set(key, spun)
      const radians = (((values.angle ?? 0) + spun) * Math.PI) / 180
      const turn = new Quaternion().setFromAxisAngle(AXES[this.staticParts[key]?.axis ?? 'y'], radians)
      base.object.position.copy(base.position).sub(base.center).applyQuaternion(turn).add(base.center)
      base.object.quaternion.copy(turn).multiply(base.quaternion)
    }
    for (const [key, base] of this.partBases) {
      if (active.has(key)) continue
      base.object.position.copy(base.position)
      base.object.quaternion.copy(base.quaternion)
      this.partBases.delete(key)
      this.spinAngles.delete(key)
    }
    this.requestRender()
  }

  /** File pose and centre of a part, read before it is first turned. */
  private partBase(key: string): PartBase | undefined {
    const known = this.partBases.get(key)
    if (known) return known
    const object = this.partObject(key)
    if (!object?.parent) return undefined
    this.scene.updateMatrixWorld(true)
    const box = new Box3().setFromObject(object)
    if (box.isEmpty()) return undefined
    const center = object.parent.worldToLocal(box.getCenter(new Vector3()))
    const base = { object, position: object.position.clone(), quaternion: object.quaternion.clone(), center }
    this.partBases.set(key, base)
    return base
  }

  /** Outlines one part (designer part list); `null` clears it. */
  setHighlight(key: string | null) {
    if (this.highlight) {
      this.scene.remove(this.highlight)
      this.highlight.dispose()
      this.highlight = undefined
    }
    const object = key ? this.partObject(key) : undefined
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
    this.clearModel()
    this.grid.children.forEach((child) => disposeObject(child))
    this.environment.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  private partTree(root: Object3D): Model3DPart[] {
    const walk = (object: Object3D, key: string): Model3DPart => ({
      key,
      name: object.name || (object instanceof Mesh ? 'Mesh' : 'Group'),
      isMesh: object instanceof Mesh,
      children: object.children.map((child, index) => walk(child, `${key}/${index}`)),
    })
    // The loader's own root is not a part; its children are.
    return root instanceof Mesh ? [walk(root, '0')] : root.children.map((child, index) => walk(child, String(index)))
  }

  private partObject(key: string): Object3D | undefined {
    if (!this.model) return undefined
    if (this.model instanceof Mesh) return key === '0' ? this.model : undefined
    let object: Object3D | undefined = this.model
    for (const index of key.split('/')) object = object?.children[Number(index)]
    return object
  }

  private restoreMaterials() {
    for (const [mesh, material] of this.originalMaterials) mesh.material = material
    this.overrideMaterials.splice(0).forEach((material) => material.dispose())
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
    const spinning = this.isSpinning()
    // Frame gaps (hidden tab) are capped so a part does not jump.
    if (spinning) this.applyRotations(this.lastFrameTime ? Math.min((now - this.lastFrameTime) / 1000, 0.1) : 0)
    this.lastFrameTime = spinning ? now : 0
    this.highlight?.update()
    this.renderer.render(this.scene, this.camera)
    if (moving || spinning || (this.autoRotate && this.controls)) this.requestRender()
  }
}
