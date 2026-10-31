import type { TagValueDelta, TagValueSnapshotResponse } from '../types'

/** Most decimals of a live tag value in watch lists and tables: 12.3456 shows as 12.35, 12.5 stays 12.5. */
export const LIVE_VALUE_MAX_DECIMALS = 2

/** `value` rounded to at most `decimals` decimals, never -0; integers, NaN and ±Infinity are unchanged. */
export function roundDecimals(value: number, decimals = LIVE_VALUE_MAX_DECIMALS): number {
  if (!Number.isFinite(value) || Number.isInteger(value)) return value
  return Number(value.toFixed(decimals)) || 0
}

/** Compact JSON of a live value, every number in it (also inside arrays and objects) rounded by `roundDecimals`. */
export function liveValueJson(value: unknown): string | undefined {
  return JSON.stringify(value, (_key, item: unknown) => (typeof item === 'number' ? roundDecimals(item) : item))
}

/**
 * Applies pushed changes to the latest snapshot. Without changed values (a
 * heartbeat) the `values` object is kept, so memoized widgets do not re-render.
 */
export function applyTagValueDelta(current: TagValueSnapshotResponse, delta: TagValueDelta): TagValueSnapshotResponse {
  let changed = false
  for (const tagId in delta.values) {
    if (Object.hasOwn(delta.values, tagId)) {
      changed = true
      break
    }
  }
  return {
    ...current,
    timestamp: delta.timestamp,
    values: changed ? { ...current.values, ...delta.values } : current.values,
    errors: delta.errors ?? current.errors,
  }
}
