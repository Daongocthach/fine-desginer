import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { TAG_LIST_PAGE_SIZE } from '@/features/tags/hooks'
import type { TagListPage } from '@/features/tags/types'
import { useDesignerStore } from '../stores/designer.store'
import { findTagRow, type TagListLayout } from '../utils/tag-list-layout.utils'
import { widgetAttachedTagIds } from '../utils/widget-tag-refs.utils'

export interface RevealTagInDataTabRequest {
  id: number
  tagId: string
  tagName?: string
}

const FLASH_DURATION_MS = 2200
const pageKey = (datasourceId: string, offset: number) => `${datasourceId}:${offset}`

/**
 * Lowercase tag IDs attached to the currently selected widget(s) on the canvas.
 * Used for passive highlighting in the Data tab without stealing focus or scroll.
 */
export function useSelectedWidgetTagIds(): Set<string> {
  const attached = useDesignerStore(
    useShallow((state) => {
      if (state.selectedIds.length === 0) return [] as string[]
      const selected = new Set(state.selectedIds)
      const ids: string[] = []
      for (const widget of state.widgets) {
        if (!selected.has(widget.id)) continue
        for (const tagId of widgetAttachedTagIds(widget)) {
          ids.push(tagId.toLowerCase())
        }
      }
      return ids
    }),
  )
  return useMemo(() => new Set(attached), [attached])
}

interface UseRevealTagInDataTabOptions {
  request?: RevealTagInDataTabRequest | null
  layout: TagListLayout
  pageByKey: Map<string, TagListPage>
  scrollToIndex: (index: number) => void
  setSearch: (value: string) => void
  resetKindFilter: () => void
  collapsedGroups: Readonly<Record<string, boolean>>
  setCollapsedGroups: Dispatch<SetStateAction<Record<string, boolean>>>
  /** Opens the folder holding a tag, when its connection is shown as a folder tree. */
  openTagFolder?: (datasourceId: string, position: number) => void
}

/**
 * Handles explicit "Locate tag in Data tab" requests: expands the target group
 * and scrolls to the row when cached, or filters by tag name for deep/unloaded pages.
 */
export function useRevealTagInDataTab({
  request,
  layout,
  pageByKey,
  scrollToIndex,
  setSearch,
  resetKindFilter,
  collapsedGroups,
  setCollapsedGroups,
  openTagFolder,
}: UseRevealTagInDataTabOptions): string | null {
  const [flashedTagId, setFlashedTagId] = useState<string | null>(null)
  // The tag to scroll to once its group and folder are open in the layout.
  const pendingRef = useRef<{ datasourceId: string; position: number } | null>(null)
  const handledRequestIdRef = useRef<number | null>(null)

  useEffect(() => {
    if (!flashedTagId) return
    const timer = window.setTimeout(() => setFlashedTagId(null), FLASH_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [flashedTagId])

  useEffect(() => {
    if (!request || handledRequestIdRef.current === request.id) return
    handledRequestIdRef.current = request.id
    const targetLower = request.tagId.toLowerCase()
    setFlashedTagId(targetLower)
    resetKindFilter()

    let found: { groupIndex: number; datasourceId: string; position: number } | null = null
    for (let groupIndex = 0; groupIndex < layout.groups.length && !found; groupIndex += 1) {
      const group = layout.groups[groupIndex]
      for (let offset = 0; offset < group.count; offset += TAG_LIST_PAGE_SIZE) {
        const page = pageByKey.get(pageKey(group.datasourceId, offset))
        if (!page) continue
        const idx = page.items.findIndex((item) => item.id.toLowerCase() === targetLower)
        if (idx >= 0) {
          found = { groupIndex, datasourceId: group.datasourceId, position: offset + idx }
          break
        }
      }
    }

    if (found) {
      const { datasourceId, position } = found
      setCollapsedGroups((current) => (current[datasourceId] ? { ...current, [datasourceId]: false } : current))
      openTagFolder?.(datasourceId, position)
      pendingRef.current = { datasourceId, position }
      return
    }

    pendingRef.current = null
    if (request.tagName) {
      setCollapsedGroups({})
      setSearch(request.tagName)
    }
  }, [layout, openTagFolder, pageByKey, request, resetKindFilter, setCollapsedGroups, setSearch])

  // Runs after the request effect above and again once opening the group or folder changes the layout.
  useEffect(() => {
    const pending = pendingRef.current
    if (!pending) return
    const groupIndex = layout.groups.findIndex((group) => group.datasourceId === pending.datasourceId)
    const rowIndex = findTagRow(layout, groupIndex, pending.position, collapsedGroups)
    if (rowIndex < 0) return
    pendingRef.current = null
    window.requestAnimationFrame(() => scrollToIndex(rowIndex))
  }, [collapsedGroups, layout, request, scrollToIndex])

  return flashedTagId
}
