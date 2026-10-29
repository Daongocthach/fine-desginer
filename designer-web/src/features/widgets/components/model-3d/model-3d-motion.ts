import { Box3, Quaternion, Vector3, type Object3D } from 'three'
import type { Model3DAxis, Model3DPartStyle, Model3DPartValues } from '../../types'
import { limitAngle } from '../../utils/model-3d.utils'

export const AXES: Record<Model3DAxis, Vector3> = {
  x: new Vector3(1, 0, 0),
  y: new Vector3(0, 1, 0),
  z: new Vector3(0, 0, 1),
}

/** Below this gap an easing angle (degrees) or travel (% of the model) has arrived. */
const SETTLED = 1e-3

/** Pose of a part before any bound motion, its joint origin and axis lengths in the parent's frame. */
interface PartBase {
  object: Object3D
  position: Vector3
  quaternion: Quaternion
  center: Vector3
  /** Pivot and axis settings the joint was read from, to notice changes. */
  jointKey: string
  /** Unit joint axis in the parent's frame. */
  axis: Vector3
  /** World length of one parent unit along the axis (parents of CAD files are often scaled). */
  scale: number
}

/** Angle and travel a part shows now, easing towards its bound values. */
interface PartPose {
  angle: number
  move: number
  /** Angle turned so far by the bound spin speed (degrees). */
  spun: number
}

/**
 * Joint origin of a part in its parent's frame: the configured pivot (model
 * coordinates, converted through `model`) or the centre of the part's bounds.
 * Read at rest: the parent's world matrix must not include bound motion.
 */
export function jointPivot(object: Object3D, pivot: Model3DPartStyle['pivot'], model: Object3D | undefined) {
  const parent = object.parent
  if (!parent) return undefined
  if (pivot && model) return parent.worldToLocal(model.localToWorld(new Vector3(...pivot)))
  const box = new Box3().setFromObject(object)
  return box.isEmpty() ? undefined : parent.worldToLocal(box.getCenter(new Vector3()))
}

/**
 * Unit joint axis of a part in its parent's frame: an axis of that frame, or
 * a model-coordinate direction converted through `model`. Read at rest.
 */
export function jointAxis(object: Object3D, axis: Model3DPartStyle['axis'], model: Object3D | undefined): Vector3 {
  const parent = object.parent
  if (typeof axis !== 'object' || !parent || !model) return AXES[typeof axis === 'string' ? axis : 'y'].clone()
  const world = new Vector3(...axis).transformDirection(model.matrixWorld)
  const inverse = parent.matrixWorld.clone().invert()
  const local = world.transformDirection(inverse)
  return local.lengthSq() > 0 ? local : AXES.y.clone()
}

/**
 * Tag-driven kinematics of a model's parts: rotation (angle, spin) around the
 * part's joint (its pivot, or its centre) and travel along its axis, each part
 * in its parent's frame so children follow their parent (arm → gripper).
 * With a motion time, bound angles and travel ease to a new value instead of
 * jumping to it.
 */
export class PartMotion {
  private readonly bases = new Map<string, PartBase>()
  private readonly poses = new Map<string, PartPose>()

  constructor(
    private readonly partObject: (key: string) => Object3D | undefined,
    private readonly updateWorld: () => void,
    /** The loaded model root: the frame of `Model3DPartStyle.pivot`. */
    private readonly model: () => Object3D | undefined = () => undefined,
  ) {}

  /**
   * Poses the driven parts after `delta` seconds; parts no longer driven go back
   * to their file pose. `modelSize` (world units) is what a travel of 100 % covers.
   * Returns whether a part is still moving (spinning or easing).
   */
  update(
    values: Record<string, Model3DPartValues>,
    styles: Record<string, Model3DPartStyle>,
    modelSize: number,
    delta: number,
  ): boolean {
    let moving = false
    const active = new Set<string>()
    // Every part back at rest first, so joints are read from rest matrices.
    this.rest()
    let worldFresh = false
    for (const [key, value] of Object.entries(values)) {
      if (value.angle === undefined && value.move === undefined && !value.spin) continue
      const jointKey = JSON.stringify([styles[key]?.pivot ?? null, styles[key]?.axis ?? null])
      if (this.bases.get(key)?.jointKey !== jointKey) {
        if (!worldFresh) this.updateWorld()
        worldFresh = true
        this.bases.delete(key)
        this.base(key, styles[key], jointKey)
      }
      const base = this.bases.get(key)
      if (!base) continue
      active.add(key)
      const style = styles[key]
      const targetAngle = limitAngle(value.angle ?? 0, style?.limits)
      const targetMove = value.move ?? 0
      const pose = this.poses.get(key) ?? { angle: targetAngle, move: targetMove, spun: 0 }
      // Exponential easing: about 95 % of the way after the motion time.
      const step = style?.motionTime ? 1 - Math.exp((-3 * delta) / style.motionTime) : 1
      pose.angle = settle(pose.angle + (targetAngle - pose.angle) * step, targetAngle)
      pose.move = settle(pose.move + (targetMove - pose.move) * step, targetMove)
      pose.spun = (pose.spun + (value.spin ?? 0) * delta) % 360
      this.poses.set(key, pose)
      if (value.spin || pose.angle !== targetAngle || pose.move !== targetMove) moving = true

      const turn = new Quaternion().setFromAxisAngle(base.axis, ((pose.angle + pose.spun) * Math.PI) / 180)
      const travel = ((pose.move / 100) * modelSize) / base.scale
      base.object.position
        .copy(base.position)
        .sub(base.center)
        .applyQuaternion(turn)
        .add(base.center)
        .addScaledVector(base.axis, travel)
      base.object.quaternion.copy(turn).multiply(base.quaternion)
    }
    // Parts no longer driven stay at rest.
    for (const key of this.bases.keys()) {
      if (active.has(key)) continue
      this.bases.delete(key)
      this.poses.delete(key)
    }
    return moving
  }

  /** Joint origin and axis of a driven part in its parent's frame (joint marker); `undefined` when it is not driven. */
  jointOf(key: string): { pivot: Vector3; axis: Vector3 } | undefined {
    const base = this.bases.get(key)
    return base && { pivot: base.center, axis: base.axis }
  }

  /** Puts every driven part back in its file pose (before the hierarchy changes). */
  rest() {
    for (const base of this.bases.values()) {
      base.object.position.copy(base.position)
      base.object.quaternion.copy(base.quaternion)
    }
  }

  /** Forgets every part (a new model was loaded, or the joint links changed). */
  clear() {
    this.bases.clear()
    this.poses.clear()
  }

  /** File pose, joint origin, axis and scale of a part, read at rest. */
  private base(key: string, style: Model3DPartStyle | undefined, jointKey: string): PartBase | undefined {
    const object = this.partObject(key)
    const parent = object?.parent
    if (!object || !parent) return undefined
    const model = this.model()
    const center = jointPivot(object, style?.pivot, model)
    if (!center) return undefined
    const axis = jointAxis(object, style?.axis, model)
    const origin = parent.localToWorld(new Vector3())
    const base = {
      object,
      position: object.position.clone(),
      quaternion: object.quaternion.clone(),
      center,
      jointKey,
      axis,
      scale: parent.localToWorld(axis.clone()).distanceTo(origin) || 1,
    }
    this.bases.set(key, base)
    return base
  }
}

function settle(value: number, target: number) {
  return Math.abs(target - value) < SETTLED ? target : value
}
