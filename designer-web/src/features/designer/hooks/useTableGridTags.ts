import { useMemo, useState } from 'react'
import { useProjectTags } from '@/features/tags/hooks'
import type { DesignerTag, WidgetBinding } from '@/features/widgets/types'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { parseCellBindingProperty } from '@/features/widgets/utils/tag-table.utils'
import type { GridSidePanel } from '../types/table-grid.types'

const NO_TAGS: DesignerTag[] = []

/** Side panel tab of the table grid editor and the project's variables it binds cells to. */
export function useTableGridTags(projectId: string | undefined, bindings: WidgetBinding[]) {
  const [panel, setPanel] = useState<GridSidePanel>('cell')
  // The project's variables are loaded on demand (the variables tab), or at once when the table already has tags.
  const [tagsRequested, setTagsRequested] = useState(false)
  const [tagSearch, setTagSearch] = useState('')
  const tagsEnabled = tagsRequested || bindings.some((binding) => parseCellBindingProperty(binding.property))
  const tagsQuery = useProjectTags(projectId, tagsEnabled)
  const allTags = tagsQuery.data ?? NO_TAGS
  const tags = useMemo(() => allTags.filter((tag) => tagBelongsToProject(tag, projectId)), [allTags, projectId])
  const tagById = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags])
  const usedTagIds = useMemo(
    () =>
      new Set(bindings.filter((binding) => parseCellBindingProperty(binding.property)).map((binding) => binding.tagId)),
    [bindings],
  )
  const selectPanel = (next: GridSidePanel) => {
    setPanel(next)
    if (next === 'tags' && projectId) setTagsRequested(true)
  }
  const visibleTags = useMemo(() => {
    const query = tagSearch.trim().toLowerCase()
    if (!query) return tags
    return tags.filter((tag) =>
      [tag.name, tag.address, tag.dataType].some((value) => value?.toLowerCase().includes(query)),
    )
  }, [tags, tagSearch])

  return {
    panel,
    selectPanel,
    requestTags: () => setTagsRequested(true),
    tagSearch,
    setTagSearch,
    tagsEnabled,
    tagsLoading: tagsQuery.isLoading,
    tagsError: tagsQuery.isError,
    tags,
    tagById,
    usedTagIds,
    visibleTags,
  }
}

export type TableGridTags = ReturnType<typeof useTableGridTags>
