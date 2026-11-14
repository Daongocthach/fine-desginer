/** Search text a table is filtered by (bindable `filterText`); empty when unset or blank. */
export function tableFilterText(config: Record<string, unknown>): string {
  const value = config.filterText
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

/**
 * Indexes of the rows with a visible cell containing `filterText` (case-insensitive substring),
 * or `null` when there is no filter and every row stays.
 */
export function filterRowIndices(
  rows: readonly Record<string, unknown>[],
  columnKeys: readonly string[],
  filterText: string,
  cellText: (value: unknown) => string,
  locale?: string,
): number[] | null {
  const needle = filterText.trim().toLocaleLowerCase(locale)
  if (!needle) return null
  const kept: number[] = []
  rows.forEach((row, index) => {
    if (columnKeys.some((key) => cellText(row[key]).toLocaleLowerCase(locale).includes(needle))) kept.push(index)
  })
  return kept
}

/** Cell markers (`rowIndex:columnKey`) re-keyed to the positions of the rows that were kept. */
export function remapRowMarkers(markers: ReadonlySet<string> | undefined, kept: readonly number[]) {
  if (!markers) return undefined
  const next = new Set<string>()
  kept.forEach((original, position) => {
    const prefix = `${original}:`
    for (const marker of markers) if (marker.startsWith(prefix)) next.add(`${position}:${marker.slice(prefix.length)}`)
  })
  return next
}
