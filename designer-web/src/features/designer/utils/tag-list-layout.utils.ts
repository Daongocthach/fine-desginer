import type { TagListGroup } from '@/features/tags/types'

/**
 * Rows of the tag manager list, laid out from the per-connection counts alone:
 * a header per connection followed by its tags unless it is collapsed. Tags
 * themselves are loaded page by page for the rows on screen.
 */
export interface TagListLayout {
  groups: readonly TagListGroup[]
  /** Row index of each group header, ascending. */
  starts: readonly number[]
  /** Total number of rows. */
  count: number
}

export type TagListRowRef =
  | { kind: 'group'; groupIndex: number }
  | { kind: 'tag'; groupIndex: number; /** Position of the tag within its connection. */ position: number }

export function buildTagListLayout(
  groups: readonly TagListGroup[],
  collapsed: Readonly<Record<string, boolean>>,
): TagListLayout {
  const starts: number[] = []
  let count = 0
  for (const group of groups) {
    starts.push(count)
    count += 1 + (collapsed[group.datasourceId] ? 0 : group.count)
  }
  return { groups, starts, count }
}

/** The group header or tag at `index` (0 <= index < layout.count). */
export function resolveTagListRow(layout: TagListLayout, index: number): TagListRowRef {
  const { starts } = layout
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (starts[middle] <= index) low = middle
    else high = middle - 1
  }
  const position = index - starts[low] - 1
  return position < 0 ? { kind: 'group', groupIndex: low } : { kind: 'tag', groupIndex: low, position }
}
