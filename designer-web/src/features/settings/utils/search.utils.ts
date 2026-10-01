/** Lower-cases text and removes Vietnamese diacritics, so `luu` matches `Lưu` and `dang` matches `Đăng`. */
export function normalizeSearchText(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').trim()
}

/** True when every word of `query` appears in one of `fields`. An empty query matches everything. */
export function matchesSearch(query: string, ...fields: string[]): boolean {
  const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean)
  if (terms.length === 0) return true
  const text = normalizeSearchText(fields.join(' '))
  return terms.every((term) => text.includes(term))
}
