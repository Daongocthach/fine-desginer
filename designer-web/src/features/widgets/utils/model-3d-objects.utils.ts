import type {
  Model3DConveyor,
  Model3DFormat,
  Model3DObject,
  Model3DObjectKind,
  Model3DObjectProperty,
  Model3DObjectValues,
  Model3DParamValue,
  Model3DPort,
  Model3DSignal,
  Model3DSignalKind,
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
/** Signal property of a generated model object: `obj_<id>_<signal key>`. */
const SIGNAL_BINDING_RE = /^obj_([a-z][a-z0-9]{0,11})_([a-z][a-z0-9]{0,15})$/
const SIGNAL_KEY_RE = /^[a-z][a-z0-9]{0,15}$/
const SIGNAL_KINDS = new Set<Model3DSignalKind>(['spin', 'angle', 'move', 'level', 'light'])
const AXES = new Set(['x', 'y', 'z'])
const MAX_SIGNALS = 32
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

function readSignals(value: unknown): Model3DSignal[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const signals: Model3DSignal[] = []
  for (const raw of value.slice(0, MAX_SIGNALS)) {
    const item = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    const key = item.key as string
    if (typeof key !== 'string' || !SIGNAL_KEY_RE.test(key) || seen.has(key)) continue
    if (MODEL_3D_OBJECT_PROPERTIES.includes(key as Model3DObjectProperty)) continue
    if (typeof item.part !== 'string' || !SIGNAL_KINDS.has(item.kind as Model3DSignalKind)) continue
    seen.add(key)
    const signal: Model3DSignal = {
      key,
      part: item.part,
      kind: item.kind as Model3DSignalKind,
      pivot: isVector(item.pivot) ? [...item.pivot] : [0, 0, 0],
      note: typeof item.note === 'string' ? item.note.slice(0, 200) : '',
    }
    if (AXES.has(item.axis as string)) signal.axis = item.axis as Model3DSignal['axis']
    if (Array.isArray(item.limits) && item.limits.length === 2 && item.limits.every(Number.isFinite))
      signal.limits = [item.limits[0] as number, item.limits[1] as number]
    if (typeof item.color === 'string' && item.color) signal.color = item.color
    signals.push(signal)
  }
  return signals
}

function readPorts(value: unknown): Model3DPort[] {
  if (!Array.isArray(value)) return []
  return value.slice(0, MAX_SIGNALS).flatMap((raw) => {
    const item = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    if (!isVector(item.at) || !isVector(item.dir)) return []
    return [{ name: typeof item.name === 'string' ? item.name.slice(0, 40) : '', at: [...item.at], dir: [...item.dir] }]
  })
}

function readEquipment(value: unknown): Model3DObject['equipment'] {
  const raw = (value && typeof value === 'object' ? value : undefined) as Record<string, unknown> | undefined
  if (!raw || typeof raw.kind !== 'string' || !raw.kind) return undefined
  const params: Record<string, Model3DParamValue> = {}
  const rawParams = raw.params && typeof raw.params === 'object' && !Array.isArray(raw.params) ? raw.params : {}
  for (const [key, item] of Object.entries(rawParams as Record<string, unknown>))
    if (typeof item === 'string' || typeof item === 'boolean' || (typeof item === 'number' && Number.isFinite(item)))
      params[key] = item
  return { kind: raw.kind, params }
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
    const equipment = readEquipment(value.equipment)
    if (equipment) object.equipment = equipment
    const signals = readSignals(value.signals)
    if (signals.length) object.signals = signals
    const ports = readPorts(value.ports)
    if (ports.length) object.ports = ports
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

export function objectSignalProperty(id: string, key: string): string {
  return `obj_${id}_${key}`
}

/** Object and signal key of an `obj_<id>_<key>` binding that is not one of the built-in properties. */
export function parseSignalBindingProperty(property: string | undefined) {
  if (!property || OBJECT_BINDING_RE.test(property)) return undefined
  const match = SIGNAL_BINDING_RE.exec(property)
  return match ? { id: match[1], key: match[2] } : undefined
}

/** Object id of any `obj_<id>_*` binding (built-in property or signal). */
export function objectIdOfBinding(property: string | undefined): string | undefined {
  return parseObjectBindingProperty(property)?.id ?? parseSignalBindingProperty(property)?.id
}

function truthy(value: unknown): boolean {
  if (typeof value === 'string') return !['', '0', 'false', 'off'].includes(value.trim().toLowerCase())
  return Boolean(value)
}

/** Object values from the widget's resolved binding values. */
export function objectBoundValues(values: WidgetConfig | undefined): Record<string, Model3DObjectValues> {
  const objects: Record<string, Model3DObjectValues> = {}
  for (const [name, value] of Object.entries(values ?? {})) {
    if (value === undefined || value === null) continue
    const signal = parseSignalBindingProperty(name)
    if (signal) {
      const object = (objects[signal.id] ??= {})
      object.signals = { ...object.signals, [signal.key]: value }
      continue
    }
    const parsed = parseObjectBindingProperty(name)
    if (!parsed) continue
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

/**
 * Objects as the viewer gets them: uploaded files resolved to URLs and, with
 * `restConveyors` (runtime without simulation), conveyors stopped unless a
 * bound `obj_<id>_speed` tag drives them.
 */
export function viewObjects(
  objects: Model3DObject[],
  resolveUrl: (url: string) => string | undefined,
  restConveyors: boolean,
): Model3DObject[] {
  return objects.map((object) => {
    const resolved = object.url ? { ...object, url: resolveUrl(object.url) ?? object.url } : object
    return restConveyors && resolved.conveyor ? { ...resolved, conveyor: { ...resolved.conveyor, speed: 0 } } : resolved
  })
}
