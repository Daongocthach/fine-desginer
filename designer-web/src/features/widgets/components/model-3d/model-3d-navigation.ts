import { MOUSE, Vector3, type PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

/** Walking speed in scene radii per second; Shift runs this many times faster. */
const WALK_SPEED = 0.8
const RUN_FACTOR = 3
/** Frame gaps (hidden tab) are capped so the camera does not jump. */
const MAX_STEP = 0.1

/** Key codes (layout-independent) → [right, up, forward] direction. */
const WALK_KEYS: Record<string, [number, number, number]> = {
  KeyW: [0, 0, 1],
  KeyS: [0, 0, -1],
  KeyA: [-1, 0, 0],
  KeyD: [1, 0, 0],
  KeyE: [0, 1, 0],
  KeyQ: [0, -1, 0],
}

const WORLD_UP = new Vector3(0, 1, 0)

/** Mouse/touch orbit, zoom and pan with a short glide after the input stops. */
export function createOrbitControls(camera: PerspectiveCamera, element: HTMLElement): OrbitControls {
  const controls = new OrbitControls(camera, element)
  controls.enableDamping = true
  controls.dampingFactor = 0.12
  controls.screenSpacePanning = true
  return controls
}

/** What a left drag does: orbit (right drag pans) or pan (right drag orbits). */
export function setLeftDrag(controls: OrbitControls, mode: 'orbit' | 'pan') {
  controls.mouseButtons.LEFT = mode === 'pan' ? MOUSE.PAN : MOUSE.ROTATE
  controls.mouseButtons.RIGHT = mode === 'pan' ? MOUSE.ROTATE : MOUSE.PAN
}

export interface KeyboardWalkHandlers {
  /** A walk key went down: the scene should start rendering frames. */
  start: () => void
  /** Every walk key is up again: the camera came to rest. */
  stop: () => void
}

/**
 * WASD walking of the orbit camera while the 3D canvas has focus: W/S forward
 * and back on the ground plane, A/D sideways, E/Q up and down, Shift faster.
 * The orbit target moves along, so orbiting continues around the new spot.
 */
export class KeyboardWalk {
  private readonly pressed = new Set<string>()
  private run = false
  private lastTime = 0
  private readonly forward = new Vector3()
  private readonly right = new Vector3()
  private readonly delta = new Vector3()

  constructor(
    private readonly element: HTMLElement,
    private readonly handlers: KeyboardWalkHandlers,
  ) {
    // Focusable so keys reach the canvas only after the user clicks it.
    element.tabIndex = 0
    element.style.outline = 'none'
    element.addEventListener('pointerdown', this.focus)
    element.addEventListener('keydown', this.keyDown)
    element.addEventListener('keyup', this.keyUp)
    element.addEventListener('blur', this.release)
  }

  get walking() {
    return this.pressed.size > 0
  }

  /** Moves the camera and target for the time since the last frame. Returns whether it is still walking. */
  step(camera: PerspectiveCamera, target: Vector3, radius: number): boolean {
    if (!this.walking) return false
    const now = performance.now()
    const seconds = this.lastTime ? Math.min((now - this.lastTime) / 1000, MAX_STEP) : 0
    this.lastTime = now
    if (!seconds) return true

    camera.getWorldDirection(this.forward).projectOnPlane(WORLD_UP)
    // Looking straight down: "forward" is the top of the screen.
    if (this.forward.lengthSq() < 1e-6) this.forward.copy(camera.up).applyQuaternion(camera.quaternion).projectOnPlane(WORLD_UP)
    this.forward.normalize()
    this.right.crossVectors(this.forward, WORLD_UP).normalize()

    this.delta.set(0, 0, 0)
    for (const code of this.pressed) {
      const [x, y, z] = WALK_KEYS[code]
      this.delta.addScaledVector(this.right, x).addScaledVector(WORLD_UP, y).addScaledVector(this.forward, z)
    }
    if (this.delta.lengthSq() === 0) return true
    const speed = Math.max(radius, 0.1) * WALK_SPEED * (this.run ? RUN_FACTOR : 1)
    this.delta.normalize().multiplyScalar(speed * seconds)
    camera.position.add(this.delta)
    target.add(this.delta)
    return true
  }

  dispose() {
    this.element.removeEventListener('pointerdown', this.focus)
    this.element.removeEventListener('keydown', this.keyDown)
    this.element.removeEventListener('keyup', this.keyUp)
    this.element.removeEventListener('blur', this.release)
    this.pressed.clear()
  }

  private readonly focus = () => this.element.focus({ preventScroll: true })

  private readonly keyDown = (event: KeyboardEvent) => {
    this.run = event.shiftKey
    // Ctrl/Cmd/Alt combinations stay designer shortcuts (save, undo, …).
    if (!(event.code in WALK_KEYS) || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    event.stopPropagation()
    if (this.pressed.has(event.code)) return
    const wasWalking = this.walking
    this.pressed.add(event.code)
    if (!wasWalking) {
      this.lastTime = 0
      this.handlers.start()
    }
  }

  private readonly keyUp = (event: KeyboardEvent) => {
    this.run = event.shiftKey
    if (!this.pressed.delete(event.code)) return
    event.stopPropagation()
    if (!this.walking) this.handlers.stop()
  }

  private readonly release = () => {
    if (!this.walking) return
    this.pressed.clear()
    this.handlers.stop()
  }
}
