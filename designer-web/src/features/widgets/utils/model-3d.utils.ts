import type {
  Model3DAxis,
  Model3DCamera,
  Model3DFormat,
  Model3DJointDetection,
  Model3DPart,
  Model3DPartProperty,
  Model3DPartStyle,
  Model3DPartValues,
  Model3DSettings,
  Model3DUpAxis,
  Model3DVector,
  WidgetConfig,
} from '../types'
import { parseLabelBindingProperty, readLabels } from './model-3d-labels.utils'
import { readObjects } from './model-3d-objects.utils'

/** Mesh formats shown as they are. */
const MESH_EXTENSIONS: Record<string, Model3DFormat> = { glb: 'glb', stl: 'stl', obj: 'obj' }

/** CAD formats the server converts to GLB. */
const CAD_EXTENSIONS = new Set(['stp', 'step', 'igs', 'iges', 'brep'])

/** Longest motion time of a part (seconds). */
export const MAX_MOTION_TIME = 60

/** Blink cycle bounds and default (milliseconds). */
export const MIN_BLINK_PERIOD_MS = 200
export const MAX_BLINK_PERIOD_MS = 10_000
export const DEFAULT_BLINK_PERIOD_MS = 1000
export const DEFAULT_BLINK_COLOR = '#ef4444'
export const MAX_TOOLTIP_LENGTH = 300

/** Opacity in % within 0–100; `undefined` for opaque (100) or invalid values. */
function readOpacity(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  const opacity = Math.min(Math.max(value, 0), 100)
  return opacity < 100 ? opacity : undefined
}

function readBlinkPeriod(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  return Math.min(Math.max(Math.round(value), MIN_BLINK_PERIOD_MS), MAX_BLINK_PERIOD_MS)
}

/** `accept` of the file inputs. */
export const MODEL_FILE_ACCEPT = '.glb,.stl,.obj,.stp,.step,.igs,.iges,.brep'

function extensionOf(name: string) {
  const match = /\.([A-Za-z0-9]{1,8})$/.exec(name.trim())
  return match ? match[1].toLowerCase() : ''
}

export function isModelFileName(name: string): boolean {
  const extension = extensionOf(name)
  return extension in MESH_EXTENSIONS || CAD_EXTENSIONS.has(extension)
}

/** STEP, IGES or BREP: converted by the server, which can take a while. */
export function isCadFileName(name: string): boolean {
  return CAD_EXTENSIONS.has(extensionOf(name))
}

/** Format of a stored model file (from its URL or name); GLB when unknown. */
export function modelFormatOf(name: string): Model3DFormat {
  return MESH_EXTENSIONS[extensionOf(name)] ?? 'glb'
}

/**
 * Up axis to start a new model with: GLB (and converted CAD files) are Y-up,
 * STL is almost always Z-up, OBJ exports are usually Y-up.
 */
export function defaultUpAxis(format: Model3DFormat): Model3DUpAxis {
  return format === 'stl' ? 'Z' : 'Y'
}

/** 3D model files of a drag-and-drop payload. */
export function extractModelFiles(dataTransfer: DataTransfer | null | undefined): File[] {
  if (!dataTransfer?.files?.length) return []
  return Array.from(dataTransfer.files).filter((file) => isModelFileName(file.name))
}

function isVector(value: unknown): value is [number, number, number] {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((item) => typeof item === 'number' && Number.isFinite(item))
  )
}

/** Unit direction of a vector axis (rounded like picked points); `undefined` for a zero or invalid vector. */
export function unitVector(value: unknown): Model3DVector | undefined {
  if (!isVector(value)) return undefined
  const length = Math.hypot(...value)
  if (length < 1e-9) return undefined
  return roundPoint(value.map((item) => item / length))
}

/** Joint axis of a style value: `x`/`z` (`y` is the default), or a unit vector. */
function readAxis(value: unknown): Model3DPartStyle['axis'] {
  if (value === 'x' || value === 'z') return value
  return unitVector(value)
}

/** Angle limits as `[min, max]` degrees, or `undefined` when invalid. */
function readLimits(value: unknown): [number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined
  const [min, max] = value as unknown[]
  if (typeof min !== 'number' || typeof max !== 'number' || !Number.isFinite(min) || !Number.isFinite(max))
    return undefined
  return min <= max ? [min, max] : undefined
}

function isPartKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d+(\/\d+)*$/.test(value)
}

function readCamera(value: unknown): Model3DCamera | undefined {
  if (!value || typeof value !== 'object') return undefined
  const { position, target } = value as Record<string, unknown>
  return isVector(position) && isVector(target) ? { position, target } : undefined
}

function readParts(value: unknown): Record<string, Model3DPartStyle> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const parts: Record<string, Model3DPartStyle> = {}
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (!raw || typeof raw !== 'object') continue
    const {
      visible,
      color,
      axis,
      limits,
      motionTime,
      pivot,
      parent,
      opacity,
      blinkColor,
      blinkPeriodMs,
      tooltip,
    } = raw as Record<string, unknown>
    const style: Model3DPartStyle = {}
    if (typeof visible === 'boolean') style.visible = visible
    if (typeof color === 'string' && color) style.color = color
    const jointAxis = readAxis(axis)
    if (jointAxis) style.axis = jointAxis
    const angleLimits = readLimits(limits)
    if (angleLimits) style.limits = angleLimits
    if (typeof motionTime === 'number' && motionTime > 0 && motionTime <= MAX_MOTION_TIME) style.motionTime = motionTime
    if (isVector(pivot)) style.pivot = [...pivot]
    const partOpacity = readOpacity(opacity)
    if (partOpacity !== undefined) style.opacity = partOpacity
    if (typeof blinkColor === 'string' && blinkColor) style.blinkColor = blinkColor
    const period = readBlinkPeriod(blinkPeriodMs)
    if (period !== undefined && period !== DEFAULT_BLINK_PERIOD_MS) style.blinkPeriodMs = period
    if (typeof tooltip === 'string' && tooltip.trim()) style.tooltip = tooltip.slice(0, MAX_TOOLTIP_LENGTH)
    if (isPartKey(parent) && parent !== key && !parent.startsWith(`${key}/`)) style.parent = parent
    if (Object.keys(style).length) parts[key] = style
  }
  return parts
}

/** Longest display name of a part. */
export const MAX_PART_NAME_LENGTH = 80

function readPartNames(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const names: Record<string, string> = {}
  for (const [key, name] of Object.entries(value as Record<string, unknown>))
    if (isPartKey(key) && typeof name === 'string' && name.trim()) names[key] = name.trim().slice(0, MAX_PART_NAME_LENGTH)
  return names
}

/** Part names with one part's display name set; an empty name restores the file's name. */
export function withPartName(names: Record<string, string>, key: string, name: string): Record<string, string> {
  const next = { ...names }
  const trimmed = name.trim().slice(0, MAX_PART_NAME_LENGTH)
  if (trimmed) next[key] = trimmed
  else delete next[key]
  return next
}

/** MODEL_3D config with defaults (new widgets: grid on, orbit on, transparent background). */
export function model3DSettings(config: WidgetConfig): Model3DSettings {
  const modelUrl = typeof config.modelUrl === 'string' ? config.modelUrl : ''
  const modelFormat =
    config.modelFormat === 'glb' || config.modelFormat === 'stl' || config.modelFormat === 'obj'
      ? config.modelFormat
      : modelFormatOf(modelUrl)
  return {
    modelUrl,
    modelName: typeof config.modelName === 'string' ? config.modelName : '',
    modelFormat,
    upAxis:
      config.upAxis === 'X' || config.upAxis === 'Z' || config.upAxis === 'Y'
        ? config.upAxis
        : defaultUpAxis(modelFormat),
    modelRotation: isVector(config.modelRotation) ? [...config.modelRotation] : [0, 0, 0],
    gridOffset: isVector(config.gridOffset) ? [...config.gridOffset] : [0, 0, 0],
    showGrid: config.showGrid !== false,
    allowOrbit: config.allowOrbit !== false,
    autoRotate: config.autoRotate === true,
    runtimeHighQuality: config.runtimeHighQuality === true,
    wireframe: config.wireframe === true,
    background: typeof config.background === 'string' && config.background ? config.background : 'transparent',
    camera: readCamera(config.camera),
    parts: readParts(config.parts),
    partNames: readPartNames(config.partNames),
    labels: readLabels(config.labels),
    objects: readObjects(config.objects),
  }
}

/** Config patch for a newly uploaded model: the old camera and part overrides belong to the old model. */
export function modelConfigPatch(asset: { url: string; name: string }): WidgetConfig {
  const modelFormat = modelFormatOf(asset.url)
  return {
    modelUrl: asset.url,
    modelName: asset.name,
    modelFormat,
    upAxis: defaultUpAxis(modelFormat),
    modelRotation: [0, 0, 0],
    gridOffset: [0, 0, 0],
    camera: undefined,
    parts: undefined,
    partNames: undefined,
    labels: undefined,
  }
}

/** Part overrides with one part's style changed; empty styles are dropped. */
export function withPartStyle(
  parts: Record<string, Model3DPartStyle>,
  key: string,
  patch: Model3DPartStyle,
): Record<string, Model3DPartStyle> {
  const next = { ...parts }
  const style = { ...parts[key], ...patch }
  if (style.visible !== false) delete style.visible
  if (!style.color) delete style.color
  const axis = readAxis(style.axis)
  if (axis) style.axis = axis
  else delete style.axis
  const limits = readLimits(style.limits)
  if (limits) style.limits = limits
  else delete style.limits
  if (!style.motionTime || style.motionTime <= 0) delete style.motionTime
  else style.motionTime = Math.min(style.motionTime, MAX_MOTION_TIME)
  if (!isVector(style.pivot)) delete style.pivot
  const opacity = readOpacity(style.opacity)
  if (opacity !== undefined) style.opacity = opacity
  else delete style.opacity
  if (!style.blinkColor) delete style.blinkColor
  const period = readBlinkPeriod(style.blinkPeriodMs)
  if (period !== undefined && period !== DEFAULT_BLINK_PERIOD_MS) style.blinkPeriodMs = period
  else delete style.blinkPeriodMs
  if (typeof style.tooltip === 'string' && style.tooltip.trim())
    style.tooltip = style.tooltip.slice(0, MAX_TOOLTIP_LENGTH)
  else delete style.tooltip
  if (!isPartKey(style.parent) || style.parent === key || style.parent.startsWith(`${key}/`)) delete style.parent
  if (Object.keys(style).length) next[key] = style
  else delete next[key]
  return next
}

export const MODEL_3D_PART_PROPERTIES: readonly Model3DPartProperty[] = [
  'color',
  'visible',
  'angle',
  'spin',
  'move',
  'opacity',
  'blink',
]

const PART_BINDING_RE = /^part_(\d+(?:_\d+)*)_(color|visible|angle|spin|move|opacity|blink)$/

/** Server limit of binding property names (`PROP_NAME_RE`). */
const MAX_BINDING_PROPERTY_LENGTH = 60

/**
 * Binding property of a part value, e.g. `part_0_2_color` for part "0/2".
 * Binding names must be identifiers, so `/` becomes `_`. `undefined` when the
 * part is too deep for the 60-character limit.
 */
export function partBindingProperty(key: string, property: Model3DPartProperty): string | undefined {
  if (!/^\d+(\/\d+)*$/.test(key)) return undefined
  const name = `part_${key.replaceAll('/', '_')}_${property}`
  return name.length <= MAX_BINDING_PROPERTY_LENGTH ? name : undefined
}

export function parsePartBindingProperty(
  property: string | undefined,
): { key: string; property: Model3DPartProperty } | undefined {
  const match = property ? PART_BINDING_RE.exec(property) : null
  return match ? { key: match[1].replaceAll('_', '/'), property: match[2] as Model3DPartProperty } : undefined
}

function truthy(value: unknown): boolean {
  if (typeof value === 'string') {
    const text = value.trim().toLowerCase()
    return text !== '' && text !== '0' && text !== 'false' && text !== 'off'
  }
  return Boolean(value)
}

function finiteNumber(value: unknown): number | undefined {
  const number =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number(value)
        : typeof value === 'boolean'
          ? Number(value)
          : NaN
  return Number.isFinite(number) ? number : undefined
}

/**
 * Part values from the widget's resolved binding values (after transforms and
 * rules): colour as text, visible as truthy, angle/spin/move as numbers.
 */
export function partBoundValues(values: WidgetConfig | undefined): Record<string, Model3DPartValues> {
  const parts: Record<string, Model3DPartValues> = {}
  for (const [name, value] of Object.entries(values ?? {})) {
    const parsed = parsePartBindingProperty(name)
    if (!parsed || value === undefined || value === null) continue
    const part = (parts[parsed.key] ??= {})
    if (parsed.property === 'color') {
      if (typeof value === 'string' && value.trim()) part.color = value.trim()
    } else if (parsed.property === 'visible') {
      part.visible = truthy(value)
    } else if (parsed.property === 'blink') {
      part.blink = truthy(value)
    } else {
      const number = finiteNumber(value)
      if (number !== undefined) part[parsed.property] = number
    }
  }
  return parts
}

/** Bindings without the part and label bindings (a new model has other parts). */
export function withoutPartBindings<T extends { property?: string }>(bindings: readonly T[] | undefined): T[] {
  return (bindings ?? []).filter(
    (binding) => !parsePartBindingProperty(binding.property) && !parseLabelBindingProperty(binding.property),
  )
}

/** Part keys that have at least one tag binding. */
export function boundPartKeys(bindings: readonly { property?: string; tagId?: string }[] | undefined): Set<string> {
  const keys = new Set<string>()
  for (const binding of bindings ?? []) {
    const parsed = binding.tagId ? parsePartBindingProperty(binding.property) : undefined
    if (parsed) keys.add(parsed.key)
  }
  return keys
}

/** Axis choice of a part's joint: `custom` for a vector axis. */
export function partAxisOf(style: Model3DPartStyle | undefined): Model3DAxis | 'custom' {
  const axis = style?.axis ?? 'y'
  return typeof axis === 'string' ? axis : 'custom'
}

/** Bound angle clamped to the part's angle limits. */
export function limitAngle(angle: number, limits: Model3DPartStyle['limits']): number {
  return limits ? Math.min(Math.max(angle, limits[0]), limits[1]) : angle
}

/** Part keys a part can be jointed to: every part except itself, its descendants and parts jointed below it. */
export function jointParentOptions(
  tree: readonly Model3DPart[],
  key: string,
  parts: Record<string, Model3DPartStyle>,
): Model3DPart[] {
  const options: Model3DPart[] = []
  const walk = (list: readonly Model3DPart[]) => {
    for (const part of list) {
      if (part.key === key || part.key.startsWith(`${key}/`)) continue
      if (!jointChainReaches(part.key, key, parts)) options.push(part)
      walk(part.children)
    }
  }
  walk(tree)
  return options
}

/** Whether `from` hangs below `target` through joint links or the file tree (a link would loop). */
function jointChainReaches(from: string, target: string, parts: Record<string, Model3DPartStyle>): boolean {
  const seen = new Set<string>()
  let current: string | undefined = from
  while (current && !seen.has(current)) {
    if (current === target || current.startsWith(`${target}/`)) return true
    seen.add(current)
    const linked: string | undefined = parts[current]?.parent
    current = linked ?? (current.includes('/') ? current.slice(0, current.lastIndexOf('/')) : undefined)
  }
  return false
}

/** Part overrides with the detected joints applied: each part hangs from its parent and turns around the found axis. */
export function withDetectedJoints(
  parts: Record<string, Model3DPartStyle>,
  detection: Model3DJointDetection,
): Record<string, Model3DPartStyle> {
  return detection.joints.reduce(
    (next, joint) => withPartStyle(next, joint.part, { parent: joint.parent, pivot: joint.pivot, axis: joint.axis }),
    parts,
  )
}

/** Keys of the parts beside `key` (same parent), itself included. */
export function siblingPartKeys(tree: readonly Model3DPart[], key: string): string[] {
  const parentKey = key.includes('/') ? key.slice(0, key.lastIndexOf('/')) : undefined
  let list: readonly Model3DPart[] = tree
  if (parentKey) {
    const find = (parts: readonly Model3DPart[]): Model3DPart | undefined => {
      for (const part of parts) {
        if (part.key === parentKey) return part
        if (parentKey.startsWith(`${part.key}/`)) return find(part.children)
      }
      return undefined
    }
    list = find(tree)?.children ?? []
  }
  return list.map((part) => part.key)
}

/** Rounds a picked point to 6 significant digits (keeps the config readable). */
export function roundPoint(point: readonly number[]): [number, number, number] {
  const round = (value: number) => (value === 0 ? 0 : Number(value.toPrecision(6)))
  return [round(point[0] ?? 0), round(point[1] ?? 0), round(point[2] ?? 0)]
}

/**
 * Part a click on the 3D view selects: the clicked part, or its parent when
 * the clicked part (or a part below the selection) is already selected, so
 * repeated clicks climb from a screw to its assembly.
 */
export function pickedPartKey(clicked: string, selected: string | null): string {
  if (!selected || !(clicked === selected || clicked.startsWith(`${selected}/`))) return clicked
  return selected.includes('/') ? selected.slice(0, selected.lastIndexOf('/')) : clicked
}

/** The part itself or its nearest ancestor among `keys` (a click on a screw belongs to its machine). */
export function nearestPartIn(key: string, has: (key: string) => boolean): string | undefined {
  for (let current: string | undefined = key; current;) {
    if (has(current)) return current
    current = current.includes('/') ? current.slice(0, current.lastIndexOf('/')) : undefined
  }
  return undefined
}

/**
 * Parts the runtime addresses one by one (styled, linked, bound, labelled or
 * clickable): everything else may be merged for speed (`mergeStaticMeshes`).
 */
export function activePartKeys(
  settings: Pick<Model3DSettings, 'parts' | 'labels'>,
  bindings: readonly { property?: string; tagId?: string }[] | undefined,
  actions: readonly { event?: string; config?: Record<string, unknown> }[] | undefined,
): string[] {
  const keys = new Set<string>(boundPartKeys(bindings))
  for (const [key, style] of Object.entries(settings.parts)) {
    keys.add(key)
    if (style.parent) keys.add(style.parent)
  }
  for (const label of settings.labels) keys.add(label.part)
  for (const action of actions ?? []) {
    const partKey = action.config?.partKey
    if (typeof partKey === 'string' && partKey) keys.add(partKey)
  }
  return [...keys].sort()
}

/** Whether an active key lies strictly below `key`. */
export function hasActivePartBelow(activeKeys: readonly string[], key: string): boolean {
  const prefix = `${key}/`
  return activeKeys.some((active) => active.startsWith(prefix))
}
