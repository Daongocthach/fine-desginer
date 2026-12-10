import type { Screen, ScreenGroup, ScreenLayoutPayload } from '@/features/screens/types'

/** A group in the list tree, with its child groups and its own screens. */
export interface ScreenGroupNode {
  group: ScreenGroup
  children: ScreenGroupNode[]
  screens: Screen[]
  /** Screens in this group and in all of its descendant groups. */
  totalScreens: number
}

/** The designer's screen list as a tree: top-level groups, and the ungrouped screens. */
export interface ScreenTree {
  roots: ScreenGroupNode[]
  ungrouped: Screen[]
  /** Every group of the project (flat), with its effective parent (null when top-level). */
  groups: ScreenGroup[]
  parentOf: Map<string, string | null>
  screensByGroup: Map<string, Screen[]>
}

/**
 * Where a dragged item lands. A screen uses `groupId` and `beforeScreenId`; a group uses
 * `parentGroupId` (null: top level). Only one of the two kinds is set per drop target.
 */
export interface ScreenDropTarget {
  groupId: string | null
  beforeScreenId: string | null
  parentGroupId?: string | null
  /** Group drop only: insert before this sibling (null: at the end of `parentGroupId`). */
  beforeGroupId?: string | null
}

function bySortOrder<T extends { sortOrder: number; createdAt: string }>(a: T, b: T) {
  return a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt)
}

/** Builds the list tree. A group whose parent is missing or unknown is shown at top level. */
export function buildScreenTree(screens: Screen[], groups: ScreenGroup[]): ScreenTree {
  const ids = new Set(groups.map((group) => group.id))
  const parentOf = new Map<string, string | null>()
  for (const group of groups) {
    parentOf.set(group.id, group.parentId && ids.has(group.parentId) ? group.parentId : null)
  }
  const childrenOf = new Map<string | null, ScreenGroup[]>()
  for (const group of groups) {
    const parent = parentOf.get(group.id) ?? null
    childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), group])
  }
  childrenOf.forEach((list) => list.sort(bySortOrder))

  const screensByGroup = new Map<string, Screen[]>()
  const ungrouped: Screen[] = []
  for (const screen of screens) {
    if (screen.groupId && ids.has(screen.groupId)) {
      screensByGroup.set(screen.groupId, [...(screensByGroup.get(screen.groupId) ?? []), screen])
    } else {
      ungrouped.push(screen)
    }
  }
  screensByGroup.forEach((list) => list.sort(bySortOrder))
  ungrouped.sort(bySortOrder)

  const build = (group: ScreenGroup, path: Set<string>): ScreenGroupNode => {
    const children = (childrenOf.get(group.id) ?? [])
      .filter((child) => !path.has(child.id))
      .map((child) => build(child, new Set([...path, child.id])))
    const own = screensByGroup.get(group.id) ?? []
    const totalScreens = own.length + children.reduce((sum, child) => sum + child.totalScreens, 0)
    return { group, children, screens: own, totalScreens }
  }

  return {
    roots: (childrenOf.get(null) ?? []).map((group) => build(group, new Set([group.id]))),
    ungrouped,
    groups,
    parentOf,
    screensByGroup,
  }
}

/** Siblings of a group (same parent), in their current order. */
function siblingsOf(tree: ScreenTree, parent: string | null, exceptId?: string): ScreenGroup[] {
  return tree.groups
    .filter((group) => group.id !== exceptId && (tree.parentOf.get(group.id) ?? null) === parent)
    .sort(bySortOrder)
}

/** True when `candidate` is `groupId` or lies inside it. Stops a group from being nested into itself. */
function isInside(tree: ScreenTree, candidate: string | null, groupId: string): boolean {
  const seen = new Set<string>()
  let current = candidate
  while (current && !seen.has(current)) {
    if (current === groupId) return true
    seen.add(current)
    current = tree.parentOf.get(current) ?? null
  }
  return false
}

/** Full arrangement with the current groups and screens, so the server gets a complete list. */
function currentPayload(tree: ScreenTree): ScreenLayoutPayload {
  return {
    groups: tree.groups.map((group) => ({
      id: group.id,
      parentId: tree.parentOf.get(group.id) ?? null,
      sortOrder: group.sortOrder,
    })),
    screens: [
      ...tree.ungrouped.map((screen) => ({ id: screen.id, groupId: null, sortOrder: screen.sortOrder })),
      ...[...tree.screensByGroup.entries()].flatMap(([groupId, list]) =>
        list.map((screen) => ({ id: screen.id, groupId, sortOrder: screen.sortOrder })),
      ),
    ],
  }
}

/**
 * Arrangement after moving one screen into a group (or to the ungrouped list), before
 * another screen of that list. Every affected list is renumbered 1..n.
 */
export function planScreenMove(tree: ScreenTree, screenId: string, target: ScreenDropTarget): ScreenLayoutPayload | null {
  if (target.beforeScreenId === screenId) return null
  const lists = new Map<string | null, string[]>()
  lists.set(null, tree.ungrouped.map((screen) => screen.id))
  // Every group is a valid target, including an empty one (it has no entry in screensByGroup).
  tree.parentOf.forEach((_, groupId) => lists.set(groupId, []))
  tree.screensByGroup.forEach((list, groupId) => lists.set(groupId, list.map((screen) => screen.id)))

  const source = [...lists.entries()].find(([, ids]) => ids.includes(screenId))
  if (!source || !lists.has(target.groupId)) return null
  const [sourceKey, sourceIds] = source
  lists.set(sourceKey, sourceIds.filter((id) => id !== screenId))

  const targetIds = [...(lists.get(target.groupId) ?? [])]
  const insertAt = target.beforeScreenId ? targetIds.indexOf(target.beforeScreenId) : -1
  if (insertAt >= 0) targetIds.splice(insertAt, 0, screenId)
  else targetIds.push(screenId)
  lists.set(target.groupId, targetIds)

  const screens: ScreenLayoutPayload['screens'] = []
  lists.forEach((ids, groupId) => ids.forEach((id, index) => screens.push({ id, groupId, sortOrder: index + 1 })))
  const payload = currentPayload(tree)
  return { groups: payload.groups, screens }
}

/**
 * Places a group under `newParentId` (null: top level), before the sibling `beforeGroupId`, or
 * at the end of the new parent's children when `beforeGroupId` is null. Returns null for an
 * invalid move (a group dropped into itself, into one of its own descendants, or before itself).
 */
export function planGroupPlacement(
  tree: ScreenTree,
  groupId: string,
  newParentId: string | null,
  beforeGroupId: string | null = null,
): ScreenLayoutPayload | null {
  if (newParentId === groupId || beforeGroupId === groupId || isInside(tree, newParentId, groupId)) return null
  const oldParent = tree.parentOf.get(groupId) ?? null
  const newSiblings = siblingsOf(tree, newParentId, groupId).map((group) => group.id)
  const insertAt = beforeGroupId ? newSiblings.indexOf(beforeGroupId) : -1
  if (insertAt >= 0) newSiblings.splice(insertAt, 0, groupId)
  else newSiblings.push(groupId)

  const sortOf = new Map<string, number>()
  newSiblings.forEach((id, position) => sortOf.set(id, position + 1))
  if (oldParent !== newParentId) {
    siblingsOf(tree, oldParent, groupId).forEach((group, position) => sortOf.set(group.id, position + 1))
  }
  const payload = currentPayload(tree)
  return {
    groups: payload.groups.map((group) => ({
      ...group,
      parentId: group.id === groupId ? newParentId : group.parentId,
      sortOrder: sortOf.get(group.id) ?? group.sortOrder,
    })),
    screens: payload.screens,
  }
}

/** Moves a group inside another group (or to the top level when `newParentId` is null), last among its siblings. */
export function planGroupReparent(tree: ScreenTree, groupId: string, newParentId: string | null): ScreenLayoutPayload | null {
  return planGroupPlacement(tree, groupId, newParentId, null)
}
