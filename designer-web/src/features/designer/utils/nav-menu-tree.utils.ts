import { MAX_NAV_MENU_DEPTH, MAX_NAV_MENU_ITEMS } from '@/features/widgets/utils/nav-menu.utils'

/**
 * Edits of a NAV_MENU item tree as stored in `config.items` (records kept as
 * they are, so half-typed rows survive). An item is addressed by its index
 * path from the top: [2, 0] is the first child of the third item.
 */
export type NavMenuDraftItem = Record<string, unknown>
export type NavMenuItemPath = readonly number[]

export function draftChildren(item: NavMenuDraftItem): NavMenuDraftItem[] {
  return Array.isArray(item.children)
    ? item.children.filter((child): child is NavMenuDraftItem => Boolean(child) && typeof child === 'object')
    : []
}

export function draftItemsOf(raw: unknown): NavMenuDraftItem[] {
  return draftChildren({ children: raw })
}

export function countDraftItems(items: readonly NavMenuDraftItem[]): number {
  return items.reduce((total, item) => total + 1 + countDraftItems(draftChildren(item)), 0)
}

export function canAddDraftItem(items: readonly NavMenuDraftItem[]): boolean {
  return countDraftItems(items) < MAX_NAV_MENU_ITEMS
}

/** Sub-items can be added down to MAX_NAV_MENU_DEPTH levels; `path` is the parent. */
export function canAddDraftChild(items: readonly NavMenuDraftItem[], path: NavMenuItemPath): boolean {
  return path.length < MAX_NAV_MENU_DEPTH && canAddDraftItem(items)
}

function newId(): string {
  return `nav-${Math.random().toString(36).slice(2, 10)}`
}

export function newDraftItem(): NavMenuDraftItem {
  return { id: newId(), label: '' }
}

/** The list holding the item at `path` replaced by `edit(list)`. */
function editList(
  items: readonly NavMenuDraftItem[],
  parentPath: NavMenuItemPath,
  edit: (list: NavMenuDraftItem[]) => NavMenuDraftItem[],
): NavMenuDraftItem[] {
  if (!parentPath.length) return edit([...items])
  const [head, ...rest] = parentPath
  return items.map((item, index) =>
    index === head ? { ...item, children: editList(draftChildren(item), rest, edit) } : item,
  )
}

export function updateDraftItem(
  items: readonly NavMenuDraftItem[],
  path: NavMenuItemPath,
  patch: NavMenuDraftItem,
): NavMenuDraftItem[] {
  const index = path[path.length - 1]
  return editList(items, path.slice(0, -1), (list) =>
    list.map((item, position) => {
      if (position !== index) return item
      const next = { ...item, ...patch }
      for (const key of Object.keys(patch)) if (patch[key] === undefined) delete next[key]
      return next
    }),
  )
}

export function removeDraftItem(items: readonly NavMenuDraftItem[], path: NavMenuItemPath): NavMenuDraftItem[] {
  const index = path[path.length - 1]
  return editList(items, path.slice(0, -1), (list) => list.filter((_, position) => position !== index))
}

/** Moves the item one place up (-1) or down (+1) among its siblings; no-op at the ends. */
export function moveDraftItem(
  items: readonly NavMenuDraftItem[],
  path: NavMenuItemPath,
  step: -1 | 1,
): NavMenuDraftItem[] {
  const index = path[path.length - 1]
  return editList(items, path.slice(0, -1), (list) => {
    const target = index + step
    if (target < 0 || target >= list.length) return list
    const next = [...list]
    ;[next[index], next[target]] = [next[target], next[index]]
    return next
  })
}

/** Adds a new item at the end of the top list (empty path) or of the children of the item at `parentPath`. */
export function addDraftItem(items: readonly NavMenuDraftItem[], parentPath: NavMenuItemPath): NavMenuDraftItem[] {
  if (!parentPath.length) return [...items, newDraftItem()]
  return editList(items, parentPath.slice(0, -1), (list) =>
    list.map((item, position) =>
      position === parentPath[parentPath.length - 1]
        ? { ...item, children: [...draftChildren(item), newDraftItem()] }
        : item,
    ),
  )
}
