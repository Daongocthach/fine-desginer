import { useCallback, useMemo, useState } from 'react'
import { TAG_LIST_PAGE_SIZE, useProjectTagPages } from '@/features/tags/hooks'
import type { TagListGroup, TagListPage, TagUsageFilter } from '@/features/tags/types'
import { buildTagTree, type TagTreeEntry } from '../utils/tag-folders.utils'
import { folderStateKey, tagFolderOf } from '../utils/tag-list-layout.utils'
import { tagShortName } from '../utils/tag-table-item.utils'

interface UseTagFolderTreesOptions {
  projectId: string
  groups: readonly TagListGroup[]
  /** Folders are off while searching: results read better as a flat list. */
  q: string
  usage?: TagUsageFilter
  groupName: (group: TagListGroup) => string
}

/**
 * Folder trees of the connections whose tags fit in one page, built once that
 * page is loaded (it is read from the cache only: the visible rows load it).
 * Larger connections stay a flat, paged list.
 */
export function useTagFolderTrees({ projectId, groups, q, usage, groupName }: UseTagFolderTreesOptions) {
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({})
  const candidates = useMemo(
    () => (q ? [] : groups.filter((group) => group.count > 1 && group.count <= TAG_LIST_PAGE_SIZE)),
    [groups, q],
  )
  const requests = useMemo(
    () => candidates.map((group) => ({ datasourceId: group.datasourceId, offset: 0, fetch: false })),
    [candidates],
  )
  const { pages } = useProjectTagPages(projectId, q, requests, usage)

  const firstPages = useMemo(() => {
    const byId = new Map<string, TagListPage>()
    candidates.forEach((group, index) => {
      const page = pages[index]
      if (page && page.items.length === group.count) byId.set(group.datasourceId, page)
    })
    return byId
  }, [candidates, pages])

  const trees = useMemo(() => {
    const byId = new Map<string, TagTreeEntry[]>()
    for (const group of candidates) {
      const page = firstPages.get(group.datasourceId)
      if (!page) continue
      const source = groupName(group)
      const tree = buildTagTree(page.items.map((item) => tagShortName(item.name, source)))
      if (tree) byId.set(group.datasourceId, tree)
    }
    return byId
  }, [candidates, firstPages, groupName])

  const toggleFolder = useCallback((datasourceId: string, key: string) => {
    const stateKey = folderStateKey(datasourceId, key)
    setOpenFolders((current) => ({ ...current, [stateKey]: !current[stateKey] }))
  }, [])

  /** Opens the folder holding the tag at `position` (for "locate in Data tab"). */
  const openTagFolder = useCallback(
    (datasourceId: string, position: number) => {
      const key = tagFolderOf(trees.get(datasourceId), position)
      if (!key) return
      const stateKey = folderStateKey(datasourceId, key)
      setOpenFolders((current) => (current[stateKey] ? current : { ...current, [stateKey]: true }))
    },
    [trees],
  )

  /** Tag ids of a folder, to drag the whole folder onto the canvas. */
  const folderTagIds = useCallback(
    (datasourceId: string, key: string) => {
      const folder = trees.get(datasourceId)?.find((entry) => entry.kind === 'folder' && entry.key === key)
      const items = firstPages.get(datasourceId)?.items
      if (!folder || folder.kind !== 'folder' || !items) return undefined
      return folder.tags.map((tag) => items[tag.position].id)
    },
    [firstPages, trees],
  )

  return { trees, openFolders, toggleFolder, openTagFolder, folderTagIds }
}
