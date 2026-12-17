import { objectSelectionKey, selectedObjectId } from '../../utils/model-3d-objects.utils'

export interface Model3DPartEntry {
  key: string
  name: string
}

export interface Model3DPartLookup {
  hasObject: (id: string) => boolean
  hasPartKey: (key: string) => boolean
  parts: readonly Model3DPartEntry[]
  /** Designer custom display names keyed by part key. */
  partNames?: Record<string, string>
}

export type PartResolution =
  | { status: 'ok'; key: string }
  | { status: 'ambiguous'; matches: string[] }
  | { status: 'not_found' }

const LEGACY_OBJECT_PREFIX = 'object:'

/**
 * Resolves a FOCUS_3D target reference (`ref`) to a scene key:
 * 1. `obj:<id>` or `object:<id>` when that scene object exists.
 * 2. Exact part key path (e.g. `442/0/1`) in the loaded model.
 * 3. Unique model node name (e.g. `CNC46`), falling back to unique custom display name.
 * Non-unique or missing names return `ambiguous` / `not_found`.
 */
export function resolveModel3DPartRef(ref: string, lookup: Model3DPartLookup): PartResolution {
  const trimmed = ref.trim()
  if (!trimmed) return { status: 'not_found' }

  const objectId =
    selectedObjectId(trimmed) ??
    (trimmed.startsWith(LEGACY_OBJECT_PREFIX) ? trimmed.slice(LEGACY_OBJECT_PREFIX.length) : undefined)
  if (objectId !== undefined)
    return objectId && lookup.hasObject(objectId) ? { status: 'ok', key: objectSelectionKey(objectId) } : { status: 'not_found' }

  if (lookup.hasPartKey(trimmed)) return { status: 'ok', key: trimmed }

  const exact = lookup.parts.filter((part) => part.name === trimmed)
  if (exact.length === 1) return { status: 'ok', key: exact[0].key }
  if (exact.length > 1) return { status: 'ambiguous', matches: exact.map((part) => part.key) }

  const trimmedName = lookup.parts.filter((part) => part.name.trim() === trimmed)
  if (trimmedName.length === 1) return { status: 'ok', key: trimmedName[0].key }
  if (trimmedName.length > 1) return { status: 'ambiguous', matches: trimmedName.map((part) => part.key) }

  if (lookup.partNames) {
    const custom = Object.entries(lookup.partNames)
      .filter(([key, name]) => lookup.hasPartKey(key) && name.trim() === trimmed)
      .map(([key]) => key)
    if (custom.length === 1) return { status: 'ok', key: custom[0] }
    if (custom.length > 1) return { status: 'ambiguous', matches: custom }
  }

  return { status: 'not_found' }
}
