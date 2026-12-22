import type { TagListGroup } from '@/features/tags/types'
import type { TagTreeEntry } from './tag-folders.utils'

/**
 * Rows of the tag manager list, laid out from the per-connection counts alone:
 * a header per connection followed by its tags unless it is collapsed. Tags
 * themselves are loaded page by page for the rows on screen. A connection
 * whose tags are all loaded can be shown as a folder tree instead.
 */
export interface TagListLayout {
  groups: readonly TagListGroup[]
  /** Row index of each group's first row (its header when shown), ascending. */
  starts: readonly number[]
  /** Total number of rows. */
  count: number
  /** False when the list holds one source only: its header would repeat the filter tab. */
  headers: boolean
  /** Explicit rows of the connections shown as a folder tree, by group index. */
  trees: ReadonlyMap<number, readonly TagTreeRow[]>
}

/** A row of a connection shown as a folder tree. */
export type TagTreeRow =
  | { kind: 'folder'; key: string; name: string; count: number; open: boolean }
  | { kind: 'tag'; position: number; label: string; depth: 0 | 1 }

export type TagListRowRef =
  | { kind: 'group'; groupIndex: number }
  | { kind: 'folder'; groupIndex: number; key: string; name: string; count: number; open: boolean }
  | {
      kind: 'tag'
      groupIndex: number
      /** Position of the tag within its connection. */
      position: number
      /** Name shown inside a folder tree. */
      label?: string
      depth: 0 | 1
    }

export interface TagListLayoutOptions {
  /** Folder trees by connection id, for connections whose tags are all loaded. */
  trees?: ReadonlyMap<string, readonly TagTreeEntry[]>
  /** Open folders, keyed by `folderStateKey`. Folders start closed. */
  openFolders?: Readonly<Record<string, boolean>>
  /** Hides the header of a single listed group. */
  hideSingleHeader?: boolean
}

export const folderStateKey = (datasourceId: string, folderKey: string) => `${datasourceId}/${folderKey}`

/** Visible rows of one tree: a folder's tags follow it while it is open. */
function flattenTree(
  datasourceId: string,
  entries: readonly TagTreeEntry[],
  openFolders: Readonly<Record<string, boolean>>,
): TagTreeRow[] {
  const rows: TagTreeRow[] = []
  for (const entry of entries) {
    if (entry.kind === 'tag') {
      rows.push({ kind: 'tag', position: entry.position, label: entry.label, depth: 0 })
      continue
    }
    const open = openFolders[folderStateKey(datasourceId, entry.key)] ?? false
    rows.push({ kind: 'folder', key: entry.key, name: entry.name, count: entry.tags.length, open })
    if (open) {
      for (const tag of entry.tags) rows.push({ kind: 'tag', position: tag.position, label: tag.label, depth: 1 })
    }
  }
  return rows
}

export function buildTagListLayout(
  groups: readonly TagListGroup[],
  collapsed: Readonly<Record<string, boolean>>,
  { trees, openFolders = {}, hideSingleHeader = false }: TagListLayoutOptions = {},
): TagListLayout {
  const headers = !(hideSingleHeader && groups.length === 1)
  const starts: number[] = []
  const treeRows = new Map<number, TagTreeRow[]>()
  let count = 0
  groups.forEach((group, groupIndex) => {
    starts.push(count)
    if (headers) count += 1
    // Without its header a group cannot be folded, so it always shows its rows.
    if (headers && collapsed[group.datasourceId]) return
    const tree = trees?.get(group.datasourceId)
    if (tree) {
      const rows = flattenTree(group.datasourceId, tree, openFolders)
      treeRows.set(groupIndex, rows)
      count += rows.length
    } else {
      count += group.count
    }
  })
  return { groups, starts, count, headers, trees: treeRows }
}

/** The group header, folder or tag at `index` (0 <= index < layout.count). */
export function resolveTagListRow(layout: TagListLayout, index: number): TagListRowRef {
  const { starts } = layout
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (starts[middle] <= index) low = middle
    else high = middle - 1
  }
  const local = index - starts[low] - (layout.headers ? 1 : 0)
  if (local < 0) return { kind: 'group', groupIndex: low }
  const row = layout.trees.get(low)?.[local]
  if (!row) return { kind: 'tag', groupIndex: low, position: local, depth: 0 }
  return { ...row, groupIndex: low }
}

/** Row index of a tag, or -1 while it is hidden (folded group or closed folder). */
export function findTagRow(
  layout: TagListLayout,
  groupIndex: number,
  position: number,
  collapsed: Readonly<Record<string, boolean>>,
): number {
  const group = layout.groups[groupIndex]
  if (!group || (layout.headers && collapsed[group.datasourceId])) return -1
  const base = layout.starts[groupIndex] + (layout.headers ? 1 : 0)
  const rows = layout.trees.get(groupIndex)
  if (!rows) return base + position
  const local = rows.findIndex((row) => row.kind === 'tag' && row.position === position)
  return local < 0 ? -1 : base + local
}

/** The folder holding the tag at `position` of a tree, if any. */
export function tagFolderOf(entries: readonly TagTreeEntry[] | undefined, position: number): string | undefined {
  for (const entry of entries ?? []) {
    if (entry.kind === 'folder' && entry.tags.some((tag) => tag.position === position)) return entry.key
  }
  return undefined
}
