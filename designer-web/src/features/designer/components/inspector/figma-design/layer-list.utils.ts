/** Immutable helpers for ordered layer lists (fills, effects, gradient stops). */

export function updateAt<T>(list: readonly T[], index: number, patch: Partial<T>): T[] {
  return list.map((item, i) => (i === index ? { ...item, ...patch } : item))
}

export function replaceAt<T>(list: readonly T[], index: number, item: T): T[] {
  return list.map((current, i) => (i === index ? item : current))
}

export function removeAt<T>(list: readonly T[], index: number): T[] {
  return list.filter((_, i) => i !== index)
}

/** Moves the item at `index` by `delta` (-1 up, +1 down); unchanged at the ends. */
export function moveBy<T>(list: readonly T[], index: number, delta: number): T[] {
  const target = index + delta
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return [...list]
  const next = [...list]
  const [item] = next.splice(index, 1)
  next.splice(target, 0, item)
  return next
}

/** The list stored under a config key, or [] when unset/invalid. */
export function configList<T>(config: Record<string, unknown>, key: string): T[] {
  const value = config[key]
  return Array.isArray(value) ? (value as T[]) : []
}

/** Config value for a list: `undefined` when empty, so the key is removed. */
export function listOrUnset<T>(list: readonly T[]): T[] | undefined {
  return list.length > 0 ? [...list] : undefined
}
