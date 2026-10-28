import { Euler, MathUtils, Quaternion, Vector3 } from 'three'
import type { Model3DSettings } from '../../types'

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
