import type { TagValueDelta, TagValueSnapshotResponse } from '../types'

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
