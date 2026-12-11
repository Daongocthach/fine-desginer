import type { Model3DObject, Model3DVector } from '../types'
import { MAX_OBJECTS, nextObjectId, withObject } from './model-3d-objects.utils'

export type ArrangeAxis = 'x' | 'z'
export type AlignEdge = 'min' | 'center' | 'max'

const AXIS_INDEX: Record<ArrangeAxis, number> = { x: 0, z: 2 }

const round = (value: number) => Number(value.toFixed(4)) + 0

/**
 * Half width (X) and half depth (Z) of an object's footprint, rotation
 * ignored. A model object's `size` is its scale, so its footprint is unknown (0).
 */
export function objectHalfExtent(object: Model3DObject): [number, number] {
  const [width, , depth] = object.size
  if (object.kind === 'model') return [0, 0]
  if (object.kind === 'cylinder' || object.kind === 'sphere') return [width / 2, width / 2]
  return [width / 2, depth / 2]
}

/** Height of the object's centre above its base (0 for objects placed by their base). */
export function objectBaseOffset(object: Model3DObject): number {
  if (object.kind === 'box' || object.kind === 'cylinder') return object.size[1] / 2
  if (object.kind === 'sphere') return object.size[0] / 2
  return 0
}

function copyOf(object: Model3DObject, id: string, position: Model3DVector): Partial<Model3DObject> {
  const copy: Partial<Model3DObject> = JSON.parse(JSON.stringify(object)) as Model3DObject
  copy.position = position.map(round) as Model3DVector
  if (object.name) copy.name = object.name
  delete copy.id
  return { ...copy, id }
}

/**
 * Copies of the objects `ids`, moved by `offset`; tag bindings and labels
 * stay with the originals. Returns the new list and the new ids (fewer when
 * the scene is full).
 */
export function duplicateObjects(
  objects: readonly Model3DObject[],
  ids: readonly string[],
  offset: Model3DVector,
): { objects: Model3DObject[]; ids: string[] } {
  const sources = ids.flatMap((id) => {
    const source = objects.find((object) => object.id === id)
    return source ? [source] : []
  })
  return pasteObjects(objects, sources, offset)
}

/** Deep snapshots of the selected objects, ready for the cross-widget clipboard (no bindings or labels). */
export function cloneObjects(objects: readonly Model3DObject[], ids: readonly string[]): Model3DObject[] {
  return ids.flatMap((id) => {
    const source = objects.find((object) => object.id === id)
    return source ? [JSON.parse(JSON.stringify(source)) as Model3DObject] : []
  })
}

/**
 * Pastes `copied` objects into `objects` with new ids (`nextObjectId`),
 * shifted by `offset`. Tag bindings and labels are not copied. Returns the
 * new list and the pasted ids (fewer when the scene reaches `MAX_OBJECTS`).
 */
export function pasteObjects(
  objects: readonly Model3DObject[],
  copied: readonly Model3DObject[],
  offset: Model3DVector,
): { objects: Model3DObject[]; ids: string[] } {
  let list = [...objects]
  const added: string[] = []
  for (const source of copied) {
    if (list.length >= MAX_OBJECTS) break
    const next = nextObjectId(list)
    const position = source.position.map((value, axis) => value + offset[axis]) as Model3DVector
    list = withObject(list, next, copyOf(source, next, position))
    added.push(next)
  }
  return { objects: list, ids: added }
}

/** Where a duplicate lands: beside the selection along X, one footprint plus a gap away. */
export function duplicateOffset(objects: readonly Model3DObject[], ids: readonly string[], step: number): Model3DVector {
  const chosen = objects.filter((object) => ids.includes(object.id))
  if (!chosen.length) return [step, 0, 0]
  const min = Math.min(...chosen.map((object) => object.position[0] - objectHalfExtent(object)[0]))
  const max = Math.max(...chosen.map((object) => object.position[0] + objectHalfExtent(object)[0]))
  return [round(Math.max(max - min, 0) + step), 0, 0]
}

/** `count` objects in a row (the original first), `spacing` apart along X and Z. */
export function arrayObject(
  objects: readonly Model3DObject[],
  id: string,
  count: number,
  spacing: [number, number],
): { objects: Model3DObject[]; ids: string[] } {
  const source = objects.find((object) => object.id === id)
  if (!source) return { objects: [...objects], ids: [] }
  let list = [...objects]
  const added: string[] = []
  for (let index = 1; index < Math.floor(count) && list.length < MAX_OBJECTS; index++) {
    const next = nextObjectId(list)
    const position: Model3DVector = [
      source.position[0] + spacing[0] * index,
      source.position[1],
      source.position[2] + spacing[1] * index,
    ]
    list = withObject(list, next, copyOf(source, next, position))
    added.push(next)
  }
  return { objects: list, ids: added }
}

/** Lines the objects up on their left/back edges, centres or right/front edges along an axis. */
export function alignObjects(
  objects: readonly Model3DObject[],
  ids: readonly string[],
  axis: ArrangeAxis,
  edge: AlignEdge,
): Model3DObject[] {
  const index = AXIS_INDEX[axis]
  const half = (object: Model3DObject) => objectHalfExtent(object)[index === 0 ? 0 : 1]
  const chosen = objects.filter((object) => ids.includes(object.id))
  if (chosen.length < 2) return [...objects]
  const lows = chosen.map((object) => object.position[index] - half(object))
  const highs = chosen.map((object) => object.position[index] + half(object))
  const target =
    edge === 'min'
      ? Math.min(...lows)
      : edge === 'max'
        ? Math.max(...highs)
        : (Math.min(...lows) + Math.max(...highs)) / 2
  return objects.map((object) => {
    if (!ids.includes(object.id)) return object
    const position = [...object.position] as Model3DVector
    position[index] = round(edge === 'min' ? target + half(object) : edge === 'max' ? target - half(object) : target)
    return { ...object, position }
  })
}

/** Spreads the objects so their centres are evenly spaced between the outermost two along an axis. */
export function distributeObjects(
  objects: readonly Model3DObject[],
  ids: readonly string[],
  axis: ArrangeAxis,
): Model3DObject[] {
  const index = AXIS_INDEX[axis]
  const chosen = objects
    .filter((object) => ids.includes(object.id))
    .sort((a, b) => a.position[index] - b.position[index])
  if (chosen.length < 3) return [...objects]
  const first = chosen[0].position[index]
  const step = (chosen[chosen.length - 1].position[index] - first) / (chosen.length - 1)
  const places = new Map(chosen.map((object, order) => [object.id, round(first + step * order)]))
  return objects.map((object) => {
    const place = places.get(object.id)
    if (place === undefined) return object
    const position = [...object.position] as Model3DVector
    position[index] = place
    return { ...object, position }
  })
}

/** Stands the objects on the floor (y = 0). */
export function dropToFloor(objects: readonly Model3DObject[], ids: readonly string[]): Model3DObject[] {
  return objects.map((object) => {
    if (!ids.includes(object.id)) return object
    const position = [...object.position] as Model3DVector
    position[1] = round(objectBaseOffset(object))
    return { ...object, position }
  })
}
