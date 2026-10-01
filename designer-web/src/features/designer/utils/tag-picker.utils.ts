/** Minimal tag shape shared by designer `DesignerTag` and API `Tag`. */
export interface TagOption {
  id: string
  name: string
  dataType?: string | null
  address?: string | null
}

/** Rows rendered at once in the tag picker; type to narrow larger projects. */
export const TAG_PICKER_MAX_RESULTS = 100

export function tagLabel(tag: Pick<TagOption, 'name' | 'dataType' | 'address'>): string {
  const meta: string[] = []
  if (tag.dataType) meta.push(tag.dataType)
  if (tag.address) meta.push(tag.address)
  return meta.length > 0 ? `${tag.name} (${meta.join(' · ')})` : tag.name
}

/** Case-insensitive match on name, address or data type, capped at `limit` rows. */
export function filterTags<T extends TagOption>(
  tags: readonly T[],
  query: string,
  limit = TAG_PICKER_MAX_RESULTS,
): { items: T[]; total: number } {
  const needle = query.trim().toLowerCase()
  const items: T[] = []
  let total = 0
  for (const tag of tags) {
    if (
      needle &&
      !tag.name.toLowerCase().includes(needle) &&
      !(tag.address ?? '').toLowerCase().includes(needle) &&
      !(tag.dataType ?? '').toLowerCase().includes(needle)
    ) {
      continue
    }
    total += 1
    if (items.length < limit) items.push(tag)
  }
  return { items, total }
}
