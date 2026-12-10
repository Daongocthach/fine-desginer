import { parsePartBindingProperty } from './model-3d.utils'
import type { Model3DPart, Model3DPartStyle, Model3DPartValues, Model3DSettings } from '../types'

/** Filter of the 3D editor's part list. */
export type Model3DPartFilter = 'all' | 'joints' | 'bound' | 'hidden'

/** Settings a part's "Copy settings" carries: how it looks and moves, not where its joint sits. */
const COPIED_STYLE_KEYS = ['color', 'opacity', 'blinkColor', 'blinkPeriodMs', 'axis', 'limits', 'motionTime'] as const

export function findPart(parts: readonly Model3DPart[], key: string): Model3DPart | undefined {
  for (const part of parts) {
    if (part.key === key) return part
    const found = findPart(part.children, key)
    if (found) return found
  }
  return undefined
}

/** Name shown for a part: the display name set in the editor, else the file's name. */
export function partDisplayName(part: Pick<Model3DPart, 'key' | 'name'>, names: Record<string, string>): string {
  return names[part.key] || part.name
}

/** Whether a part has a joint set up (axis, origin, limits or a linked parent). */
export function hasJoint(style: Model3DPartStyle | undefined): boolean {
  return Boolean(style && (style.axis || style.pivot || style.limits || style.parent))
}

/** Number of tags bound to each part key. */
export function boundCountByPart(bindings: readonly { property?: string; tagId?: string }[] | undefined) {
  const counts = new Map<string, number>()
  for (const binding of bindings ?? []) {
    const parsed = binding.tagId ? parsePartBindingProperty(binding.property) : undefined
    if (parsed) counts.set(parsed.key, (counts.get(parsed.key) ?? 0) + 1)
  }
  return counts
}

export interface PartMatch {
  part: Model3DPart
  /** Names of the assemblies above it, outermost first. */
  path: string[]
}

/**
 * Parts matching a search text (file or display name, case-insensitive) and
 * a filter, flattened with their assembly path. Large trees stop at `limit`.
 */
export function matchParts(
  tree: readonly Model3DPart[],
  query: string,
  filter: Model3DPartFilter,
  settings: Pick<Model3DSettings, 'parts' | 'partNames'>,
  boundKeys: ReadonlySet<string>,
  limit = 500,
): PartMatch[] {
  const text = query.trim().toLowerCase()
  const matches: PartMatch[] = []
  const passes = (part: Model3DPart) => {
    const style = settings.parts[part.key]
    if (filter === 'joints' && !hasJoint(style)) return false
    if (filter === 'bound' && !boundKeys.has(part.key)) return false
    if (filter === 'hidden' && style?.visible !== false) return false
    if (!text) return true
    return (
      part.name.toLowerCase().includes(text) || (settings.partNames[part.key] ?? '').toLowerCase().includes(text)
    )
  }
  const walk = (parts: readonly Model3DPart[], path: string[]) => {
    for (const part of parts) {
      if (matches.length >= limit) return
      if (passes(part)) matches.push({ part, path })
      walk(part.children, [...path, partDisplayName(part, settings.partNames)])
    }
  }
  walk(tree, [])
  return matches
}

/**
 * Bound values that show one part alone: every sibling of the part, and of
 * each assembly above it, is hidden (on top of the tag-driven values).
 */
export function isolationValues(
  tree: readonly Model3DPart[],
  key: string,
  values: Record<string, Model3DPartValues>,
): Record<string, Model3DPartValues> {
  const next = { ...values }
  let level: readonly Model3DPart[] = tree
  const segments = key.split('/')
  for (let depth = 0; depth < segments.length; depth++) {
    const pathKey = segments.slice(0, depth + 1).join('/')
    for (const part of level) if (part.key !== pathKey) next[part.key] = { ...next[part.key], visible: false }
    const inPath = level.find((part) => part.key === pathKey)
    if (!inPath) break
    level = inPath.children
  }
  return next
}

/** The copyable settings of a part (`null` when it has none). */
export function copiedStyle(style: Model3DPartStyle | undefined): Model3DPartStyle | null {
  if (!style) return null
  const copied: Model3DPartStyle = {}
  for (const name of COPIED_STYLE_KEYS) if (style[name] !== undefined) Object.assign(copied, { [name]: style[name] })
  return Object.keys(copied).length ? copied : null
}

/** Part styles with copied settings pasted on several parts (their joint origin and links kept). */
export function pasteStyle(
  parts: Record<string, Model3DPartStyle>,
  keys: readonly string[],
  copied: Model3DPartStyle,
): Record<string, Model3DPartStyle> {
  const next = { ...parts }
  for (const key of keys) next[key] = { ...next[key], ...copied }
  return next
}

/** Part styles with the look and joint settings of several parts dropped (they look and move as in the file). */
export function resetStyles(
  parts: Record<string, Model3DPartStyle>,
  keys: readonly string[],
): Record<string, Model3DPartStyle> {
  const next = { ...parts }
  for (const key of keys) delete next[key]
  return next
}
