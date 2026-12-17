import { Box3, Sphere, Vector3, type Object3D, type PerspectiveCamera, type Scene } from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Model3DCamera, Model3DView } from '../../types'
import { resolveModel3DPartRef, type Model3DPartLookup } from './model-3d-part-resolve'
import { cameraOf, fitDistance, lookAtFrom, VIEW_DIRECTIONS } from './model-3d-placement'

export interface Model3DFocusOptions {
  /** Smoothly animate the camera instead of jumping immediately. */
  animate?: boolean
  /** Animation duration in milliseconds (default 700). */
  duration?: number
  /** Distance multiplier relative to the default fit distance (default 1). */
  distance?: number
  /** Outline the focused part with a selection box until the next focus/home (runtime FOCUS_3D). */
  mark?: boolean
}

export const DEFAULT_CAMERA_TWEEN_MS = 700

/** Hermite smoothstep easing in `[0, 1]`. */
export function smoothstep(t: number): number {
  const clamped = Math.min(1, Math.max(0, t))
  return clamped * clamped * (3 - 2 * clamped)
}

interface TweenState {
  fromPosition: Vector3
  fromTarget: Vector3
  toPosition: Vector3
  toTarget: Vector3
  startTime: number
  duration: number
}

/**
 * Smooth camera flight between two `(position, target)` pairs using smoothstep
 * interpolation, driven by the scene's existing on-demand frame loop.
 */
export class CameraTween {
  private state: TweenState | null = null

  get active(): boolean {
    return this.state !== null
  }

  start(
    fromPosition: Vector3,
    fromTarget: Vector3,
    toPosition: Vector3,
    toTarget: Vector3,
    duration = DEFAULT_CAMERA_TWEEN_MS,
    now = performance.now(),
  ) {
    this.state = {
      fromPosition: fromPosition.clone(),
      fromTarget: fromTarget.clone(),
      toPosition: toPosition.clone(),
      toTarget: toTarget.clone(),
      startTime: now,
      duration: Math.max(0, duration),
    }
  }

  cancel() {
    this.state = null
  }

  /**
   * Advances the tween to `now`, updating `camera.position`, `target` and
   * `camera.lookAt(target)`. Returns `true` while still running.
   */
  step(camera: PerspectiveCamera, target: Vector3, now = performance.now()): boolean {
    const current = this.state
    if (!current) return false
    const raw = current.duration > 0 ? (now - current.startTime) / current.duration : 1
    const t = smoothstep(raw)
    camera.position.lerpVectors(current.fromPosition, current.toPosition, t)
    target.lerpVectors(current.fromTarget, current.toTarget, t)
    camera.lookAt(target)
    if (raw >= 1) {
      this.state = null
      return false
    }
    return true
  }
}

export interface CameraPose {
  position: Vector3
  target: Vector3
}

/** Destination `(position, target)` for focusing a bounding sphere from the current viewing direction. */
export function focusCameraGoal(
  camera: PerspectiveCamera,
  currentTarget: Vector3,
  sphere: Sphere,
  sceneRadius: number,
  distanceMultiplier?: number,
): CameraPose {
  const direction = camera.position.clone().sub(currentTarget)
  if (direction.lengthSq() < 1e-10) direction.set(1, 0.8, 1)
  direction.normalize()
  const factor =
    typeof distanceMultiplier === 'number' && Number.isFinite(distanceMultiplier) && distanceMultiplier > 0
      ? distanceMultiplier
      : 1
  const radius = Math.max(sphere.radius, sceneRadius / 500)
  const target = sphere.center.clone()
  const position = target.clone().addScaledVector(direction, fitDistance(camera, radius) * factor)
  return { position, target }
}

/** Destination `(position, target)` for returning to the saved camera, or fitting the whole model. */
export function homeCameraGoal(
  camera: PerspectiveCamera,
  currentTarget: Vector3,
  savedCamera: Model3DCamera | undefined,
  defaultTarget: Vector3,
  sceneRadius: number,
): CameraPose {
  if (savedCamera) return { position: new Vector3(...savedCamera.position), target: new Vector3(...savedCamera.target) }
  const direction = camera.position.clone().sub(currentTarget)
  if (direction.lengthSq() < 1e-10) direction.set(1, 0.8, 1)
  direction.normalize()
  const target = defaultTarget.clone()
  const position = target.clone().addScaledVector(direction, fitDistance(camera, sceneRadius))
  return { position, target }
}

function isAttachedTo(object: Object3D, root: Scene): boolean {
  for (let current: Object3D | null = object; current; current = current.parent) if (current === root) return true
  return false
}

/** World-space bounding box of a part/object, falling back to pre-merge bounds for statically merged parts. */
export function boxOfPart(
  object: Object3D | undefined,
  scene: Scene,
  model: Object3D | undefined,
  mergedBounds: ReadonlyMap<string, Box3>,
  key: string,
): Box3 | undefined {
  if (object && isAttachedTo(object, scene)) {
    object.updateWorldMatrix(true, true)
    const live = new Box3().setFromObject(object)
    if (!live.isEmpty()) return live
  }
  const localBox = mergedBounds.get(key)
  if (!localBox || !model) return undefined
  scene.updateMatrixWorld(true)
  const worldBox = localBox.clone().applyMatrix4(model.matrixWorld)
  return worldBox.isEmpty() ? undefined : worldBox
}

/**
 * Owns camera positioning, preset views, saved home view and smoothstep focus/home
 * flights for a `Model3DScene`.
 */
export class SceneCamera {
  private saved = false
  private homeCamera?: Model3DCamera
  private readonly defaultTarget = new Vector3()
  private radius = 1
  private readonly tween = new CameraTween()

  constructor(
    readonly camera: PerspectiveCamera,
    readonly target: Vector3,
    private readonly getControls: () => OrbitControls | undefined,
    private readonly requestRender: () => void,
  ) {}

  get hasSavedCamera(): boolean {
    return this.saved
  }

  setFrame(defaultTarget: Vector3, radius: number) {
    this.defaultTarget.copy(defaultTarget)
    this.radius = radius
    this.camera.near = radius / 100
    this.camera.far = radius * 200
    this.camera.updateProjectionMatrix()
    const controls = this.getControls()
    if (controls) {
      controls.minDistance = radius * 0.05
      controls.maxDistance = radius * 50
    }
  }

  cancelTween() {
    this.tween.cancel()
  }

  stepTween(now: number): boolean {
    if (!this.tween.active) return false
    const running = this.tween.step(this.camera, this.target, now)
    const controls = this.getControls()
    if (controls) {
      if (running) controls.target.copy(this.target)
      else this.syncControls(true)
    }
    return running
  }

  focus(
    ref: string,
    lookup: Model3DPartLookup,
    getBounds: (key: string) => Sphere | undefined,
    options?: Model3DFocusOptions,
  ): string | undefined {
    const resolved = resolveModel3DPartRef(ref, lookup)
    if (resolved.status !== 'ok') {
      console.warn(
        resolved.status === 'ambiguous'
          ? `[MODEL_3D] FOCUS_3D: part name "${ref}" is ambiguous (${resolved.matches.length} matches)`
          : `[MODEL_3D] FOCUS_3D: part "${ref}" not found`,
      )
      return undefined
    }
    const sphere = getBounds(resolved.key)
    if (!sphere) {
      console.warn(`[MODEL_3D] FOCUS_3D: part "${ref}" has no geometry bounds`)
      return undefined
    }
    this.moveTo(focusCameraGoal(this.camera, this.target, sphere, this.radius, options?.distance), options)
    return resolved.key
  }

  home(options?: Pick<Model3DFocusOptions, 'animate' | 'duration'>) {
    this.moveTo(homeCameraGoal(this.camera, this.target, this.homeCamera, this.defaultTarget, this.radius), options)
  }

  setView(view: Model3DView) {
    this.tween.cancel()
    this.lookFrom(new Vector3(...VIEW_DIRECTIONS[view]))
  }

  fit() {
    this.tween.cancel()
    const direction = this.camera.position.clone().sub(this.target)
    this.lookFrom(direction.lengthSq() === 0 ? direction.set(1, 0.8, 1) : direction)
  }

  getCamera(): Model3DCamera {
    return cameraOf(this.camera, this.target)
  }

  setCamera(camera: Model3DCamera | undefined) {
    this.tween.cancel()
    this.saved = Boolean(camera)
    this.homeCamera = camera ? { position: [...camera.position], target: [...camera.target] } : undefined
    if (!camera) {
      this.setView('iso')
      return
    }
    this.target.set(...camera.target)
    this.camera.position.set(...camera.position)
    this.camera.lookAt(this.target)
    this.syncControls()
  }

  private moveTo(goal: CameraPose, options?: Pick<Model3DFocusOptions, 'animate' | 'duration'>) {
    const duration = options?.duration ?? DEFAULT_CAMERA_TWEEN_MS
    if (options?.animate && duration > 0) {
      this.tween.start(this.camera.position, this.target, goal.position, goal.target, duration)
      this.requestRender()
      return
    }
    this.tween.cancel()
    this.target.copy(goal.target)
    this.camera.position.copy(goal.position)
    this.camera.lookAt(this.target)
    this.syncControls()
  }

  private lookFrom(direction: Vector3) {
    lookAtFrom(this.camera, this.target, direction, this.radius)
    this.syncControls()
  }

  private syncControls(resetDamping = false) {
    const controls = this.getControls()
    if (controls) {
      const damping = controls.enableDamping
      if (resetDamping) controls.enableDamping = false
      controls.target.copy(this.target)
      controls.update()
      if (resetDamping) controls.enableDamping = damping
    }
    this.requestRender()
  }
}
