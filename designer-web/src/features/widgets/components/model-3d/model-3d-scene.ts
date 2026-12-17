import {
  Box3,
  Group,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  Sphere,
  type Object3D,
  type Texture,
} from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type {
  Model3DCamera,
  Model3DFormat,
  Model3DLabel,
  Model3DLabelValues,
  Model3DObject,
  Model3DObjectChange,
  Model3DObjectValues,
  Model3DPart,
  Model3DPartStyle,
  Model3DPartValues,
  Model3DPick,
  Model3DUpAxis,
  Model3DSettings,
  Model3DView,
} from '../../types'
import { ModelRig } from './model-3d-joints'
import { disposeObject, loadModelFile } from './model-3d-loaders'
import { ModelMaterials } from './model-3d-materials'
import { ObjectEditing } from './model-3d-object-editing'
import { ModelLabels } from './model-3d-labels'
import { mergeStaticMeshes } from './model-3d-merge'
import { DrawProxies, proxyActiveKeys } from './model-3d-draw-proxies'
import { addStudioLighting } from './model-3d-lighting'
import { AdaptiveResolution } from './model-3d-resolution'
import { SceneObjects } from './model-3d-objects'
import { ScenePointer } from './model-3d-pointer'
import { objectSelectionKey, objectsExtent, selectedObjectId } from '../../utils/model-3d-objects.utils'
import { hasActivePartBelow } from '../../utils/model-3d.utils'
import { boundLookKey, partLook } from './model-3d-looks'
import { PartMotion } from './model-3d-motion'
import { FramePacer } from './model-3d-frame-pacer'
import { createOrbitControls, KeyboardWalk, setLeftDrag } from './model-3d-navigation'
import { FocusMark, SceneHighlights } from './model-3d-highlight'
import { boxOfPart, SceneCamera, type Model3DFocusOptions } from './model-3d-camera-tween'
import { groundPosition, layoutSceneFrame, modelOrientation } from './model-3d-placement'
import { niceSize, rebuildGrid } from './model-3d-grid'

/** Frame-rate cap of `lowPower` scenes while something moves. */
const LOW_POWER_FPS = 30

/** Grid and empty-scene size in model units (metres for converted CAD files). */
const EMPTY_SIZE = 2

/** Whether the browser can draw WebGL 2 (old HMI panels and test DOMs cannot). */
export function supportsWebGL(): boolean {
  return typeof window !== 'undefined' && typeof window.WebGL2RenderingContext !== 'undefined'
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
  /** Scene objects were moved, turned or resized with the gizmo or a drag (interactive scenes; enables both). */
  onObjectChange?: (changes: Model3DObjectChange[]) => void
  /** A drag started on a scene object (the editor selects it). */
  onObjectGrab?: (id: string) => void
  /**
   * Weak runtime panels: no antialiasing, at most the screen's own resolution
   * and LOW_POWER_FPS frames per second while something moves.
   */
  lowPower?: boolean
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
  /** WASD walking while the canvas has focus (interactive scenes). */
  private readonly walk?: KeyboardWalk
  private readonly grid = new Group()
  /** Centres the model on the grid (world-space offset). */
  private readonly modelRoot = new Group()
  /** Turns Z-up files to the viewer's Y-up; holds the model. */
  private readonly pivot = new Group()
  private readonly resizeObserver: ResizeObserver
  private readonly materials = new ModelMaterials()
  private readonly environment: Texture
  private model?: Object3D
  /** Part keys, joint links, picking and the joint marker. */
  private readonly rig = new ModelRig()
  /** Labels pinned above parts. */
  private readonly labels: ModelLabels
  private labelConfig: Model3DLabel[] = []
  /** Part whose joint marker is shown. */
  private jointKey: string | null = null
  /** Clicks also fit the round face under them (joint axis picking). */
  private fitCylinder = false
  /** Clicks and hovering on the canvas. */
  private readonly pointer: ScenePointer
  /** Objects added next to the model (primitives, other models, conveyors). */
  private readonly objects = new SceneObjects(
    () => this.requestRender(),
    () => this.setLabels(this.labelConfig),
  )
  private objectConfigs: Model3DObject[] = []
  /** Objects frame the view while no model is loaded; refit when their box changes. */
  private objectsFrame = ''
  private readonly view: SceneCamera
  private mergedBounds = new Map<string, Box3>()
  private partNames: Record<string, string> = {}
  /** Gizmo and floor drag of scene objects (designer only). */
  private readonly editing?: ObjectEditing
  private gridSize = EMPTY_SIZE
  private staticParts: Record<string, Model3DPartStyle> = {}
  private boundParts: Record<string, Model3DPartValues> = {}
  /** `boundLookKey` of the bound values the part looks were last applied with. */
  private appliedLookKey: string | undefined
  /** Parts turned or moved by bound values. */
  private readonly motion = new PartMotion(
    (key) => this.rig.object(key),
    () => this.scene.updateMatrixWorld(true),
    () => this.model,
  )
  /** A part spins or eases towards a new bound value. */
  private moving = false
  private lastFrameTime = 0
  /** Outlines of the selected parts/objects and the hovered part. */
  private readonly highlights = new SceneHighlights(this.scene, (key) => this.objectOf(key))
  private readonly focusMark = new FocusMark(this.scene, (...args) => this.labels.showBadge(this.scene, ...args))
  private radius = EMPTY_SIZE / 2
  private modelSize = EMPTY_SIZE
  private gridOffset: Model3DSettings['gridOffset'] = [0, 0, 0]
  private autoRotate = false
  /** The user stopped orbiting; the camera is reported once damping settles. */
  private cameraSettling = false
  /** Designer: static parts drawn merged (`setDrawProxies`); runtime merges for good instead. */
  private drawProxies = false
  private readonly proxies = new DrawProxies({
    added: (mesh) => this.materials.add(mesh),
    removed: (mesh) => this.materials.remove(mesh),
    materialOf: (mesh) => this.materials.originalOf(mesh),
  })
  private readonly resolution: AdaptiveResolution
  private readonly pacer: FramePacer
  private loadToken = 0
  private disposed = false

  constructor(
    private readonly container: HTMLElement,
    private readonly options: Model3DSceneOptions,
  ) {
    const lowPower = options.lowPower === true
    this.renderer = new WebGLRenderer({
      antialias: !lowPower,
      alpha: true,
      powerPreference: lowPower ? 'low-power' : 'default',
    })
    const pixelRatio = window.devicePixelRatio || 1
    this.resolution = new AdaptiveResolution(this.renderer, lowPower ? Math.min(pixelRatio, 1) : pixelRatio)
    this.pacer = new FramePacer(() => this.render(), container, lowPower ? 1000 / LOW_POWER_FPS : 0)
    this.view = new SceneCamera(
      this.camera,
      this.target,
      () => this.controls,
      () => this.requestRender(),
    )
    this.renderer.setClearColor(0x000000, 0)
    const canvas = this.renderer.domElement
    canvas.style.display = 'block'
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    container.appendChild(canvas)

    this.environment = addStudioLighting(this.renderer, this.scene)

    this.modelRoot.add(this.pivot)
    this.scene.add(this.modelRoot, this.grid, this.rig.marker, this.objects.root)
    rebuildGrid(this.grid, EMPTY_SIZE)

    if (options.interactive) {
      const controls = createOrbitControls(this.camera, canvas)
      controls.addEventListener('start', () => this.view.cancelTween())
      controls.addEventListener('change', () => this.requestRender())
      // Damping keeps moving the camera after the input ends: reported now (the
      // editor may close at once) and again where it settles.
      controls.addEventListener('end', () => {
        options.onCameraChange?.(this.getCamera())
        this.cameraSettling = true
        this.requestRender()
      })
      this.controls = controls
      const settled = () => options.onCameraChange?.(this.getCamera())
      this.walk = new KeyboardWalk(canvas, {
        start: () => {
          this.view.cancelTween()
          this.requestRender()
        },
        stop: settled,
      })
    }
    const onObjectChange = options.onObjectChange
    if (options.interactive && onObjectChange)
      this.editing = new ObjectEditing({
        camera: this.camera,
        canvas,
        scene: this.scene,
        orbit: this.controls,
        objects: this.objects,
        pickAt: (x, y) => this.pickAt(x, y),
        snapStep: () => this.gridSize / 20,
        render: () => this.requestRender(),
        onChange: onObjectChange,
        onGrab: options.onObjectGrab,
      })
    this.pointer = new ScenePointer(canvas, {
      click: (x, y) => options.onPick?.(this.pickAt(x, y, this.fitCylinder)),
      hover: (x, y) => options.onHover?.(this.pickAt(x, y, false), x, y),
      leave: () => options.onHover?.(null, 0, 0),
      busy: () => this.editing?.busy ?? false,
    })
    this.setView('iso')

    this.labels = new ModelLabels(container)
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    this.resize()
  }

  /** Loads a model, replacing the current one. Resolves with its part tree (empty when superseded). */
  async load(url: string, format: Model3DFormat, name: string): Promise<Model3DPart[]> {
    const token = ++this.loadToken
    const object = await loadModelFile(url, format, name)
    if (this.disposed || token !== this.loadToken) {
      disposeObject(object)
      return []
    }
    this.clearModel()
    this.model = object
    this.materials.capture(object)
    this.pivot.add(object)
    const tree = this.rig.load(object)
    this.materials.applyWireframe(this.model)
    this.layout()
    return tree
  }

  clearModel() {
    this.view.cancelTween()
    this.mergedBounds.clear()
    this.appliedLookKey = undefined
    this.highlights.clear()
    this.focusMark.clear()
    if (this.model) {
      this.materials.restore()
      this.pivot.remove(this.model)
      disposeObject(this.model)
      this.model = undefined
    }
    this.materials.clear()
    this.proxies.forget()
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
    this.materials.setWireframe(wireframe, this.model)
    this.requestRender()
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

  /** Labels pinned above parts and scene objects; placed with the parts at rest. */
  setLabels(labels: Model3DLabel[]) {
    this.labelConfig = labels
    this.motion.rest()
    this.scene.updateMatrixWorld(true)
    this.labels.build(labels, (key) => {
      const objectId = selectedObjectId(key)
      return objectId ? this.objects.object(objectId) : this.rig.object(key)
    })
    this.applyMotion(0)
  }

  /** Tag-driven label values (value text, colour). */
  setLabelValues(values: Record<string, Model3DLabelValues>) {
    this.labels.setValues(values)
    this.requestRender()
  }

  /** Whether moving the pointer reports the part under it (`onHover`); one pick per frame at most. */
  setHoverEnabled(enabled: boolean) {
    this.pointer.setHoverEnabled(enabled)
  }

  /** Tag-driven part values; they win over the designer overrides. */
  setPartValues(values: Record<string, Model3DPartValues>) {
    this.boundParts = values
    // Only angles, spins or travel changed (simulated or live motion, many
    // times a second): pose the parts, keep their materials.
    if (this.model && boundLookKey(values) === this.appliedLookKey) {
      this.applyMotion(0)
      return
    }
    this.applyParts()
  }

  /** Visibility and colour (parents apply before children, so a child's colour wins), then motion. */
  private applyParts() {
    this.materials.restore()
    if (!this.model) return
    this.appliedLookKey = boundLookKey(this.boundParts)
    // Joint links first: the motion reads joints at rest in the linked hierarchy.
    this.rig.link(this.staticParts, () => {
      this.motion.rest()
      this.motion.clear()
    })
    this.model.traverse((object) => {
      object.visible = true
    })
    const values = this.boundParts
    if (this.drawProxies)
      this.proxies.update(this.model, (object) => this.rig.keyOf(object), proxyActiveKeys(this.staticParts, values))
    const keys = [...new Set([...Object.keys(this.staticParts), ...Object.keys(values)])].sort(
      (a, b) => a.split('/').length - b.split('/').length,
    )
    for (const key of keys) {
      const object = this.rig.object(key)
      if (!object) continue
      const bound = values[key] ?? {}
      const visible = bound.visible ?? this.staticParts[key]?.visible
      if (visible === false) object.visible = false
      const look = partLook(this.staticParts[key], bound)
      if (look) this.materials.applyLook(object, look)
    }
    this.applyMotion(0)
    this.materials.applyWireframe(this.model)
    this.requestRender()
  }

  /** Poses the driven parts after `delta` seconds (see `PartMotion`). */
  private applyMotion(delta: number) {
    this.moving = this.motion.update(this.boundParts, this.staticParts, this.modelSize, delta)
    this.requestRender()
  }

  /**
   * Draws the parts nothing styles, drives or joints merged (designer): the
   * original meshes stay pickable. Off at runtime, which merges for good.
   */
  setDrawProxies(enabled: boolean) {
    if (enabled === this.drawProxies) return
    this.drawProxies = enabled
    if (!enabled) this.proxies.clear()
    this.applyParts()
  }

  /** Outlines the selected parts/objects and the part hovered in the part list. */
  setHighlight(keys: readonly string[], hover: string | null = null) {
    this.editing?.setSelection(keys)
    this.highlights.set(keys, hover)
    this.requestRender()
  }

  /** Part (key path) or scene object (`object:<id>`). */
  private objectOf(key: string): Object3D | undefined {
    const objectId = selectedObjectId(key)
    return objectId ? this.objects.object(objectId) : this.rig.object(key)
  }

  /** Designer custom display names of parts (used as fallback when resolving FOCUS_3D names). */
  setPartNames(partNames: Record<string, string>) {
    this.partNames = partNames
  }

  /** Turns the camera on a part (key path, unique node name, or `object:<id>`); `mark` outlines it. */
  focus(ref: string, options?: Model3DFocusOptions) {
    const box = (part: string) => boxOfPart(this.objectOf(part), this.scene, this.model, this.mergedBounds, part)
    const lookup = {
      hasObject: (id: string) => Boolean(this.objects.object(id)),
      hasPartKey: (key: string) => Boolean(this.rig.object(key)),
      parts: this.rig.entries(),
      partNames: this.partNames,
    }
    const key = this.view.focus(ref, lookup, (part) => box(part)?.getBoundingSphere(new Sphere()), options)
    if (options?.mark && key) this.focusMark.show(box(key), this.partNames[key] || this.objectOf(key)?.name || ref, key)
    this.requestRender()
  }

  /** Returns the camera to the widget's saved camera, or fits the whole model when none is saved. */
  home(options?: Pick<Model3DFocusOptions, 'animate' | 'duration'>) {
    this.focusMark.clear()
    this.view.home(options)
    this.requestRender()
  }

  /** What a left drag does (designer toolbar). */
  setNavigation(mode: 'orbit' | 'pan') {
    if (this.controls) setLeftDrag(this.controls, mode)
  }

  setView(view: Model3DView) {
    this.view.setView(view)
  }

  /** Keeps the viewing direction and zooms so the whole model fits. */
  fit() {
    this.view.fit()
  }

  getCamera(): Model3DCamera {
    return this.view.getCamera()
  }

  /** Applies a saved camera, or the iso view when none is saved. */
  setCamera(camera: Model3DCamera | undefined) {
    this.view.setCamera(camera)
  }

  dispose() {
    this.disposed = true
    this.pacer.dispose()
    this.resizeObserver.disconnect()
    this.controls?.dispose()
    this.walk?.dispose()
    this.pointer.dispose()
    this.editing?.dispose()
    this.objects.dispose()
    this.clearModel()
    this.labels.dispose()
    this.rig.dispose()
    this.grid.children.forEach((child) => disposeObject(child))
    this.environment.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  /** Part or object under a client position, whichever is nearer the camera. */
  pickAt(clientX: number, clientY: number, fitCylinder = false): Model3DPick | null {
    this.scene.updateMatrixWorld(true)
    const canvas = this.renderer.domElement
    const part = this.rig.pick(clientX, clientY, canvas, this.camera, fitCylinder)
    const object = this.objects.pick(clientX, clientY, canvas, this.camera)
    if (object && (!part || object.distance < (part.distance ?? Infinity)))
      return { key: objectSelectionKey(object.id), point: [0, 0, 0], distance: object.distance }
    return part
  }

  /**
   * Merges the meshes of parts nothing addresses one by one (runtime only,
   * right after loading): far fewer draw calls for large CAD assemblies.
   */
  mergeStatic(activeKeys: readonly string[]) {
    if (!this.model) return
    const { removed, added, bounds } = mergeStaticMeshes(
      this.model,
      (object) => this.rig.keyOf(object),
      (key) => hasActivePartBelow(activeKeys, key),
    )
    this.mergedBounds = bounds
    this.materials.replaceMerged(removed, added)
    this.materials.applyWireframe(this.model)
    this.requestRender()
  }

  /** Objects added next to the model; the gizmo follows a rebuilt object. */
  setObjects(objects: Model3DObject[]) {
    this.objectConfigs = objects
    this.objects.set(objects)
    this.highlights.rebuild()
    this.editing?.setConfigs(objects)
    this.setLabels(this.labelConfig)
    const frame = this.model ? '' : JSON.stringify(objectsExtent(objects) ?? null)
    if (frame === this.objectsFrame) return
    this.objectsFrame = frame
    this.layout()
    if (!this.view.hasSavedCamera) this.setView('iso')
  }

  setObjectValues(values: Record<string, Model3DObjectValues>) {
    this.objects.setValues(values)
  }

  /** Gizmo, floor drag and drop point of scene objects (interactive scenes with `onObjectChange`). */
  get objectEditing(): ObjectEditing | undefined {
    return this.editing
  }

  /** Centres the model on the grid, sizes the grid and camera range to it. */
  private layout() {
    const { size, radius } = layoutSceneFrame(
      this.scene,
      this.modelRoot,
      this.model,
      this.objectConfigs,
      EMPTY_SIZE,
      this.target,
      this.radius,
    )
    this.radius = radius
    this.view.setFrame(this.target, this.radius)
    this.modelSize = size
    this.gridSize = niceSize(size * 1.5)
    rebuildGrid(this.grid, this.gridSize)
    this.setGroundOffset(this.gridOffset)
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
    if (!this.disposed) this.pacer.request()
  }

  private render() {
    if (this.disposed) return
    const now = performance.now()
    const tweening = this.view.stepTween(now)
    const walking =
      !tweening && this.controls ? (this.walk?.step(this.camera, this.controls.target, this.radius) ?? false) : false
    // Damping and auto-rotate keep moving after the input stops.
    const moving = (!tweening && (this.controls?.update() ?? false)) || walking
    if (!tweening && this.controls) this.target.copy(this.controls.target)
    if (this.cameraSettling && !moving) {
      this.cameraSettling = false
      this.options.onCameraChange?.(this.getCamera())
    }
    const animating = this.moving
    // Frame gaps (hidden tab) are capped so a part does not jump.
    if (animating) this.applyMotion(this.lastFrameTime ? Math.min((now - this.lastFrameTime) / 1000, 0.1) : 0)
    this.lastFrameTime = animating ? now : 0
    this.materials.updateBlinking(now)
    const objectsMoving = this.objects.update(now)
    this.highlights.update()
    this.rig.updateMarker(this.modelSize, (key) => this.motion.jointOf(key))
    this.resolution.frame(now)
    this.renderer.render(this.scene, this.camera)
    this.labels.render(this.scene, this.camera)
    if (
      tweening ||
      moving ||
      this.moving ||
      objectsMoving ||
      this.materials.hasBlinking ||
      (this.autoRotate && this.controls)
    )
      this.requestRender()
  }
}
