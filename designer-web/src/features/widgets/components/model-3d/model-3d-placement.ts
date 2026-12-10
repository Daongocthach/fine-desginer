import { Euler, MathUtils, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import type { Model3DCamera, Model3DSettings, Model3DView } from '../../types'

/** Direction from the target to the camera of each preset view. */
export const VIEW_DIRECTIONS: Record<Model3DView, [number, number, number]> = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  top: [0, 1, 0.0001],
  iso: [1, 0.8, 1],
}

/** Convert the file's up axis first, then rotate in the viewer's world axes. */
export function modelOrientation(upAxis: Model3DSettings['upAxis'], rotation: Model3DSettings['modelRotation']) {
  const sourceUp = upAxis === 'X' ? new Vector3(1, 0, 0) : upAxis === 'Z' ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0)
  const correction = new Quaternion().setFromUnitVectors(sourceUp, new Vector3(0, 1, 0))
  const [x, y, z] = rotation.map(MathUtils.degToRad)
  return new Quaternion().setFromEuler(new Euler(x, y, z)).multiply(correction)
}

/** Percentages keep controls usable for both metre and millimetre models. */
export function groundPosition(offset: Model3DSettings['gridOffset'], modelSize: number) {
  return new Vector3(...offset).multiplyScalar(modelSize / 100)
}

/** Camera distance at which a sphere of `radius` fills the view (with a margin). */
export function fitDistance(camera: PerspectiveCamera, radius: number) {
  const fov = (camera.fov * Math.PI) / 180
  const aspect = Math.max(camera.aspect, 0.3)
  const horizontal = 2 * Math.atan(Math.tan(fov / 2) * aspect)
  return (radius / Math.sin(Math.min(fov, horizontal) / 2)) * 1.2
}

/** Puts the camera on `direction` from `target`, far enough to see a sphere of `radius` around it. */
export function lookAtFrom(camera: PerspectiveCamera, target: Vector3, direction: Vector3, radius: number) {
  camera.position.copy(target).addScaledVector(direction.normalize(), fitDistance(camera, radius))
  camera.lookAt(target)
}

/** Saved form of a camera (rounded, so small float noise does not count as a change). */
export function cameraOf(camera: PerspectiveCamera, target: Vector3): Model3DCamera {
  const round = (value: number) => Math.round(value * 10000) / 10000
  const vector = (value: Vector3) => value.toArray().map(round) as [number, number, number]
  return { position: vector(camera.position), target: vector(target) }
}
