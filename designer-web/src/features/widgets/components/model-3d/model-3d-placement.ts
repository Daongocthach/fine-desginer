import { Box3, Euler, MathUtils, Quaternion, Sphere, Vector3, type Group, type Object3D, type PerspectiveCamera, type Scene } from 'three'
import type { Model3DCamera, Model3DObject, Model3DSettings, Model3DView } from '../../types'
import { objectsExtent } from '../../utils/model-3d-objects.utils'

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

/** Centres `modelRoot` on the grid (standing on Y=0) and returns the resulting frame size, radius and target. */
export function layoutSceneFrame(
  scene: Scene,
  modelRoot: Group,
  model: Object3D | undefined,
  objectConfigs: readonly Model3DObject[],
  emptySize: number,
  target: Vector3,
  previousRadius: number,
): { size: number; radius: number } {
  modelRoot.position.set(0, 0, 0)
  let size = emptySize
  let radius = previousRadius
  if (model) {
    scene.updateMatrixWorld(true)
    const box = new Box3().setFromObject(modelRoot)
    if (!box.isEmpty()) {
      const center = box.getCenter(new Vector3())
      modelRoot.position.set(-center.x, -box.min.y, -center.z)
      const sphere = box.getBoundingSphere(new Sphere())
      radius = Math.max(sphere.radius, 1e-3)
      size = Math.max(box.max.x - box.min.x, box.max.z - box.min.z, box.max.y - box.min.y)
      target.set(0, (box.max.y - box.min.y) / 2, 0)
    }
  } else {
    const extent = objectsExtent(objectConfigs)
    radius = extent?.radius ?? emptySize / 2
    size = extent?.size ?? emptySize
    target.set(...(extent?.center ?? [0, 0, 0]))
  }
  return { size, radius }
}
