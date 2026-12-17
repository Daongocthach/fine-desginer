import type { Model3DLabel, Model3DLabelValues, Model3DVector, WidgetConfig } from '../types'

/** Label identifiers are short so binding names stay identifiers (`label_<id>_value`). */
const LABEL_ID_RE = /^[a-z][a-z0-9]{0,11}$/
const LABEL_BINDING_RE = /^label_([a-z][a-z0-9]{0,11})_(value|color|accent)$/
/** A model part key (`0/2`) or a scene object (`obj:<id>`). */
const PART_KEY_RE = /^(\d+(\/\d+)*|obj:[a-z][a-z0-9]{0,11})$/

export const DEFAULT_LABEL_FONT_SIZE = 12
export const MIN_LABEL_FONT_SIZE = 8
export const MAX_LABEL_FONT_SIZE = 48
export const MAX_LABEL_DECIMALS = 6
/** Most labels one widget shows. */
export const MAX_LABELS = 100

export type Model3DLabelProperty = 'value' | 'color' | 'accent'

function isVector(value: unknown): value is Model3DVector {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((item) => typeof item === 'number' && Number.isFinite(item))
  )
}

function text(value: unknown, max: number): string | undefined {
  return typeof value === 'string' && value.trim() ? value.slice(0, max) : undefined
}

/** One label from a stored config, or `undefined` when it has no valid id or part. */
function readLabel(raw: unknown): Model3DLabel | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const {
    id,
    part,
    text: caption,
    unit,
    decimals,
    offset,
    color,
    background,
    fontSize,
  } = raw as Record<string, unknown>
  if (typeof id !== 'string' || !LABEL_ID_RE.test(id) || typeof part !== 'string' || !PART_KEY_RE.test(part))
    return undefined
  const label: Model3DLabel = { id, part }
  const captionText = text(caption, 200)
  if (captionText) label.text = captionText
  const unitText = text(unit, 20)
  if (unitText) label.unit = unitText
  if (typeof decimals === 'number' && Number.isInteger(decimals) && decimals >= 0 && decimals <= MAX_LABEL_DECIMALS)
    label.decimals = decimals
  if (isVector(offset) && offset.some((value) => value !== 0)) label.offset = [...offset]
  const colorText = text(color, 50)
  if (colorText) label.color = colorText
  const backgroundText = text(background, 50)
  if (backgroundText) label.background = backgroundText
  if (typeof fontSize === 'number' && Number.isFinite(fontSize) && fontSize !== DEFAULT_LABEL_FONT_SIZE)
    label.fontSize = Math.min(Math.max(Math.round(fontSize), MIN_LABEL_FONT_SIZE), MAX_LABEL_FONT_SIZE)
  return label
}

/** Labels of a MODEL_3D config: valid ones, unique ids, at most `MAX_LABELS`. */
export function readLabels(value: unknown): Model3DLabel[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const labels: Model3DLabel[] = []
  for (const raw of value) {
    const label = readLabel(raw)
    if (!label || seen.has(label.id)) continue
    seen.add(label.id)
    labels.push(label)
    if (labels.length >= MAX_LABELS) break
  }
  return labels
}

/** First free label id (`l1`, `l2`, ...). */
export function nextLabelId(labels: readonly Model3DLabel[]): string {
  const used = new Set(labels.map((label) => label.id))
  let index = 1
  while (used.has(`l${index}`)) index++
  return `l${index}`
}

/** Labels with one label changed (normalised like a stored config); `null` removes it. */
export function withLabel(
  labels: readonly Model3DLabel[],
  id: string,
  patch: Partial<Model3DLabel> | null,
): Model3DLabel[] {
  if (patch === null) return labels.filter((label) => label.id !== id)
  const existing = labels.find((label) => label.id === id)
  const next = readLabel({ ...existing, ...patch, id })
  if (!next) return [...labels]
  return existing ? labels.map((label) => (label.id === id ? next : label)) : [...labels, next]
}

export function labelBindingProperty(id: string, property: Model3DLabelProperty): string {
  return `label_${id}_${property}`
}

export function parseLabelBindingProperty(property: string | undefined) {
  const match = property ? LABEL_BINDING_RE.exec(property) : null
  return match ? { id: match[1], property: match[2] as Model3DLabelProperty } : undefined
}

/** Label values from the widget's resolved binding values. */
export function labelBoundValues(values: WidgetConfig | undefined): Record<string, Model3DLabelValues> {
  const labels: Record<string, Model3DLabelValues> = {}
  for (const [name, value] of Object.entries(values ?? {})) {
    const parsed = parseLabelBindingProperty(name)
    if (!parsed || value === undefined || value === null) continue
    const label = (labels[parsed.id] ??= {})
    if (parsed.property === 'value') label.value = value
    else if (typeof value === 'string' && value.trim()) label[parsed.property] = value.trim()
  }
  return labels
}

/** Text a label shows: caption, then the value (rounded) and unit; the part name when there is neither. */
export function labelText(label: Model3DLabel, value: unknown, partName: string): string {
  let shown = ''
  if (value !== undefined && value !== null && value !== '') {
    const number =
      typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN
    shown = Number.isFinite(number) && label.decimals !== undefined ? number.toFixed(label.decimals) : String(value)
    if (label.unit) shown = `${shown} ${label.unit}`
  }
  const caption = label.text ?? (shown ? '' : partName)
  return [caption, shown].filter(Boolean).join(' ')
}
