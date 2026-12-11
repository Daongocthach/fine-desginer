import { Vector3, type Object3D } from 'three'
import type { Model3DPort } from '../../types'

/** Ports point at each other when their directions are at least this opposite (cosine). */
const FACING = -0.7

export interface PortHolder {
  root: Object3D
  ports: readonly Model3DPort[]
}

interface WorldPort {
  at: Vector3
  dir: Vector3
}

function worldPorts({ root, ports }: PortHolder): WorldPort[] {
  root.updateMatrixWorld(true)
  return ports.map((port) => ({
    at: new Vector3(...port.at).applyMatrix4(root.matrixWorld),
    dir: new Vector3(...port.dir).transformDirection(root.matrixWorld),
  }))
}

/**
 * Where `moving` goes so that one of its ports meets a facing port of another
 * object, when one comes within `reach` of it at `position`; `null` when none
 * does. Only the place snaps: the object keeps its turn.
 */
export function snapToPorts(
  moving: PortHolder,
  others: readonly PortHolder[],
  position: Vector3,
  reach: number,
): Vector3 | null {
  if (!moving.ports.length) return null
  const saved = moving.root.position.clone()
  moving.root.position.copy(position)
  const mine = worldPorts(moving)
  moving.root.position.copy(saved)
  moving.root.updateMatrixWorld(true)
  let best: { distance: number; shift: Vector3 } | null = null
  for (const other of others) {
    if (other.root === moving.root || !other.ports.length) continue
    for (const theirs of worldPorts(other))
      for (const port of mine) {
        if (port.dir.dot(theirs.dir) > FACING) continue
        const distance = port.at.distanceTo(theirs.at)
        if (distance <= reach && (!best || distance < best.distance))
          best = { distance, shift: theirs.at.clone().sub(port.at) }
      }
  }
  return best ? position.clone().add(best.shift) : null
}
