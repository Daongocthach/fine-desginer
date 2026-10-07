/** Minimal tag shape shared by designer `DesignerTag` and API `Tag`. */
export interface TagOption {
  id: string
  name: string
  dataType?: string | null
  address?: string | null
  access?: string | null
}

/** Rows rendered at once in the tag picker; type to narrow larger projects. */
export const TAG_PICKER_MAX_RESULTS = 100

export type TagTypeCategory = 'ALL' | 'NUMBER' | 'BOOLEAN' | 'STRING'

export function getTagTypeCategory(dataType?: string | null): 'NUMBER' | 'BOOLEAN' | 'STRING' | 'OTHER' {
  if (!dataType) return 'OTHER'
  const dt = dataType.toUpperCase()
  if (
    dt.includes('FLOAT') ||
    dt.includes('DOUBLE') ||
    dt.includes('INT') ||
    dt.includes('REAL') ||
    dt.includes('BYTE') ||
    dt.includes('WORD') ||
    dt.includes('NUM')
  ) {
    return 'NUMBER'
  }
  if (dt.includes('BOOL') || dt.includes('BIT')) {
    return 'BOOLEAN'
  }
  if (dt.includes('STR') || dt.includes('CHAR') || dt.includes('TEXT')) {
    return 'STRING'
  }
  return 'OTHER'
}

export function tagLabel(tag: Pick<TagOption, 'name' | 'dataType' | 'address'>): string {
  const meta: string[] = []
  if (tag.dataType) meta.push(tag.dataType)
  if (tag.address) meta.push(tag.address)
  return meta.length > 0 ? `${tag.name} (${meta.join(' · ')})` : tag.name
}

/** Case-insensitive match on name, address or data type, and category filter, capped at `limit` rows. */
export function filterTags<T extends TagOption>(
  tags: readonly T[],
  query: string,
  category: TagTypeCategory = 'ALL',
  limit = TAG_PICKER_MAX_RESULTS,
): { items: T[]; total: number } {
  const needle = query.trim().toLowerCase()
  const items: T[] = []
  let total = 0
  for (const tag of tags) {
    if (category !== 'ALL') {
      const cat = getTagTypeCategory(tag.dataType)
      if (cat !== category) continue
    }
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
