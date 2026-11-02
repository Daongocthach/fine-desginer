import type {
  Model3DConveyor,
  Model3DFormat,
  Model3DObject,
  Model3DObjectKind,
  Model3DObjectProperty,
  Model3DObjectValues,
  Model3DVector,
  WidgetConfig,
} from '../types'

export const MODEL_3D_OBJECT_KINDS: readonly Model3DObjectKind[] = ['box', 'cylinder', 'sphere', 'conveyor', 'model']
export const MODEL_3D_OBJECT_PROPERTIES: readonly Model3DObjectProperty[] = ['color', 'visible', 'blink', 'speed']
/** Most objects one widget holds. */
export const MAX_OBJECTS = 200
/** Prefix of an object's key in the 3D editor selection (part keys are digit paths). */
export const OBJECT_SELECTION_PREFIX = 'obj:'

const OBJECT_ID_RE = /^[a-z][a-z0-9]{0,11}$/
const OBJECT_BINDING_RE = /^obj_([a-z][a-z0-9]{0,11})_(color|visible|blink|speed)$/
const FORMATS = new Set<Model3DFormat>(['glb', 'stl', 'obj'])

function isVector(value: unknown): value is Model3DVector {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((item) => typeof item === 'number' && Number.isFinite(item))
  )
}

function positive(value: unknown, fallback: Model3DVector): Model3DVector {
  return isVector(value) && value.every((item) => item > 0) ? [...value] : [...fallback]
}

function number(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(Math.max(value, min), max) : fallback
}

/** Size a new object starts with, in model units. */
export function defaultObjectSize(kind: Model3DObjectKind, unit: number): Model3DVector {
  if (kind === 'conveyor') return [unit * 2, unit * 0.4, unit * 0.5]
  if (kind === 'model') return [1, 1, 1]
  return [unit * 0.3, unit * 0.3, unit * 0.3]
}

export function defaultConveyor(unit: number): Model3DConveyor {
  return { speed: unit * 0.3, spacing: unit * 0.4, itemShape: 'box', itemSize: [unit * 0.15, unit * 0.15, unit * 0.15] }
}

function readConveyor(value: unknown, size: Model3DVector): Model3DConveyor {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const unit = size[0] / 2
  const fallback = defaultConveyor(unit)
  const conveyor: Model3DConveyor = {
    speed: number(raw.speed, fallback.speed, -1e6, 1e6),
    spacing: number(raw.spacing, fallback.spacing, size[0] / 200, size[0]),
    itemShape: raw.itemShape === 'cylinder' ? 'cylinder' : 'box',
    itemSize: positive(raw.itemSize, fallback.itemSize),
  }
  if (typeof raw.itemColor === 'string' && raw.itemColor) conveyor.itemColor = raw.itemColor
  if (typeof raw.beltColor === 'string' && raw.beltColor) conveyor.beltColor = raw.beltColor
  return conveyor
}

function readObject(raw: unknown): Model3DObject | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const value = raw as Record<string, unknown>
  const kind = value.kind as Model3DObjectKind
  if (typeof value.id !== 'string' || !OBJECT_ID_RE.test(value.id) || !MODEL_3D_OBJECT_KINDS.includes(kind))
    return undefined
  if (kind === 'model' && (typeof value.url !== 'string' || !value.url)) return undefined
  const size = positive(value.size, defaultObjectSize(kind, 1))
  const object: Model3DObject = {
    id: value.id,
    kind,
    position: isVector(value.position) ? [...value.position] : [0, 0, 0],
    rotation: isVector(value.rotation) ? [...value.rotation] : [0, 0, 0],
    size,
  }
  if (typeof value.name === 'string' && value.name.trim()) object.name = value.name.slice(0, 100)
  if (typeof value.color === 'string' && value.color) object.color = value.color
  if (typeof value.opacity === 'number' && value.opacity >= 0 && value.opacity < 100) object.opacity = value.opacity
  if (kind === 'model') {
    object.url = value.url as string
    object.format = FORMATS.has(value.format as Model3DFormat) ? (value.format as Model3DFormat) : 'glb'
  }
  if (kind === 'conveyor') object.conveyor = readConveyor(value.conveyor, size)
  return object
}

/** Objects of a MODEL_3D config: valid ones, unique ids, at most `MAX_OBJECTS`. */
export function readObjects(value: unknown): Model3DObject[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const objects: Model3DObject[] = []
  for (const raw of value) {
    const object = readObject(raw)
    if (!object || seen.has(object.id)) continue
    seen.add(object.id)
    objects.push(object)
    if (objects.length >= MAX_OBJECTS) break
  }
  return objects
}

export function nextObjectId(objects: readonly Model3DObject[]): string {
  const used = new Set(objects.map((object) => object.id))
  let index = 1
  while (used.has(`o${index}`)) index++
  return `o${index}`
}

/** Objects with one object added or changed (normalised like a stored config); `null` removes it. */
export function withObject(
  objects: readonly Model3DObject[],
  id: string,
  patch: Partial<Model3DObject> | null,
): Model3DObject[] {
  if (patch === null) return objects.filter((object) => object.id !== id)
  const existing = objects.find((object) => object.id === id)
  const next = readObject({ ...existing, ...patch, id })
  if (!next) return [...objects]
  return existing ? objects.map((object) => (object.id === id ? next : object)) : [...objects, next]
}

export function objectBindingProperty(id: string, property: Model3DObjectProperty): string {
  return `obj_${id}_${property}`
}

export function parseObjectBindingProperty(property: string | undefined) {
  const match = property ? OBJECT_BINDING_RE.exec(property) : null
  return match ? { id: match[1], property: match[2] as Model3DObjectProperty } : undefined
}

function truthy(value: unknown): boolean {
  if (typeof value === 'string') return !['', '0', 'false', 'off'].includes(value.trim().toLowerCase())
  return Boolean(value)
}

/** Object values from the widget's resolved binding values. */
export function objectBoundValues(values: WidgetConfig | undefined): Record<string, Model3DObjectValues> {
  const objects: Record<string, Model3DObjectValues> = {}
  for (const [name, value] of Object.entries(values ?? {})) {
    const parsed = parseObjectBindingProperty(name)
    if (!parsed || value === undefined || value === null) continue
    const object = (objects[parsed.id] ??= {})
    if (parsed.property === 'color') {
      if (typeof value === 'string' && value.trim()) object.color = value.trim()
    } else if (parsed.property === 'speed') {
      const speed = typeof value === 'number' ? value : Number(value)
      if (Number.isFinite(speed)) object.speed = speed
    } else {
      object[parsed.property] = truthy(value)
    }
  }
  return objects
}

/**
 * Box around the objects (rotation ignored; a loaded model counts as its
 * place), to frame a scene that has no main model: centre, largest side and
 * bounding radius, rounded so small edits do not move the view.
 */
export function objectsExtent(objects: readonly Model3DObject[]) {
  if (!objects.length) return undefined
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (const { kind, position, size } of objects) {
    const round = kind === 'cylinder' || kind === 'sphere'
    const half = kind === 'model' ? 0 : Math.max(size[0], round ? size[0] : size[2]) / 2
    const height = kind === 'model' ? 0 : kind === 'sphere' ? size[0] : size[1]
    const bottom = kind === 'conveyor' ? 0 : -height / 2
    const low = [position[0] - half, position[1] + bottom, position[2] - half]
    const high = [position[0] + half, position[1] + bottom + height, position[2] + half]
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], low[axis])
      max[axis] = Math.max(max[axis], high[axis])
    }
  }
  const fixed = (value: number) => Number(value.toFixed(3))
  const sides = [0, 1, 2].map((axis) => max[axis] - min[axis])
  return {
    center: [0, 1, 2].map((axis) => fixed((min[axis] + max[axis]) / 2)) as Model3DVector,
    size: fixed(Math.max(...sides)),
    radius: fixed(Math.max(Math.hypot(...sides) / 2, 0.5)),
  }
}

export function objectSelectionKey(id: string): string {
  return `${OBJECT_SELECTION_PREFIX}${id}`
}

/** Object id of an editor selection key, or `undefined` for a model part. */
export function selectedObjectId(key: string | null | undefined): string | undefined {
  return key?.startsWith(OBJECT_SELECTION_PREFIX) ? key.slice(OBJECT_SELECTION_PREFIX.length) : undefined
}
