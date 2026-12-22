/**
 * Folders of the variable explorer, derived from tag names alone (no schema):
 * `Line1.Speed` and `Line1/Speed` go in `Line1`, `SET1Applied` and
 * `Line2_Speed` in `SET1` / `Line2`, `pump_on` in `pump`. A folder needs at
 * least two tags; a tag alone under its prefix stays loose.
 */

/** Smallest number of tags that makes a folder. */
const MIN_FOLDER_SIZE = 2
/** Separators that always split a path: `Line1.Speed`, `Line1/Speed`. */
const PATH_SEPARATOR = /[./\\]/
/** Letters then digits followed by a new word: `SET1Applied`, `Line2_Speed`, `TK01-Level`. */
const NUMBERED_PREFIX = /^([A-Za-z]+\d+)(?=[A-Z_\- ])/
const LEADING_SEPARATORS = /^[._\-/\\ ]+/

/** The folder of one tag name, if any. */
export function tagFolderKey(name: string): string | undefined {
  const separator = name.search(PATH_SEPARATOR)
  if (separator > 0 && separator < name.length - 1) return name.slice(0, separator)
  const numbered = NUMBERED_PREFIX.exec(name)
  if (numbered) return numbered[1]
  const underscore = name.indexOf('_')
  if (underscore > 0 && underscore < name.length - 1) return name.slice(0, underscore)
  return undefined
}

/** Name of a tag inside its folder: `SET1Applied` in `SET1` is `Applied`. */
export function tagLeafName(name: string, folder: string): string {
  const leaf = name.slice(folder.length).replace(LEADING_SEPARATORS, '')
  return leaf || name
}

export interface TagTreeLeaf {
  kind: 'tag'
  /** Position of the tag in its connection's list. */
  position: number
  /** Name shown in the row: the leaf name inside a folder. */
  label: string
}

export interface TagTreeFolder {
  kind: 'folder'
  /** Case-insensitive folder key, unique within the connection. */
  key: string
  /** Folder name as written in its first tag. */
  name: string
  tags: TagTreeLeaf[]
}

export type TagTreeEntry = TagTreeFolder | TagTreeLeaf

/**
 * Folders and loose tags of one connection, in list order (a folder sits where
 * its first tag would). Returns undefined when folders would not help: no
 * folder at all, or a single folder holding every tag.
 */
export function buildTagTree(names: readonly string[]): TagTreeEntry[] | undefined {
  const keys = names.map((name) => {
    const folder = tagFolderKey(name)
    return folder ? { key: folder.toLowerCase(), folder } : undefined
  })
  const sizes = new Map<string, number>()
  for (const entry of keys) if (entry) sizes.set(entry.key, (sizes.get(entry.key) ?? 0) + 1)

  const entries: TagTreeEntry[] = []
  const folders = new Map<string, TagTreeFolder>()
  names.forEach((name, position) => {
    const entry = keys[position]
    if (!entry || (sizes.get(entry.key) ?? 0) < MIN_FOLDER_SIZE) {
      entries.push({ kind: 'tag', position, label: name })
      return
    }
    let folder = folders.get(entry.key)
    if (!folder) {
      folder = { kind: 'folder', key: entry.key, name: entry.folder, tags: [] }
      folders.set(entry.key, folder)
      entries.push(folder)
    }
    folder.tags.push({ kind: 'tag', position, label: tagLeafName(name, entry.folder) })
  })

  if (folders.size === 0) return undefined
  if (folders.size === 1 && entries.length === 1) return undefined
  return entries
}
