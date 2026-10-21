import { useDeferredValue, useMemo } from 'react'
import { useProjectTags } from '@/features/tags/hooks'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { selectWidgets } from '../stores/designer.selectors'
import { useDesignerStore } from '../stores/designer.store'
import { findScreenProblems } from '../utils/screen-problems.utils'

/**
 * Binding problems of the open screen against the project's tags (the same
 * cached query the designer already reads). `tags` is undefined until the
 * list loads, and tag checks wait for it. Deferred, so typing and dragging
 * are not slowed down by the check.
 */
export function useScreenProblems() {
  const widgets = useDeferredValue(useDesignerStore(selectWidgets))
  const projectId = useDesignerStore((state) => state.screen?.projectId)
  const tagsQuery = useProjectTags(projectId)
  const tags = useMemo(
    () => tagsQuery.data?.filter((tag) => tagBelongsToProject(tag, projectId)),
    [projectId, tagsQuery.data],
  )
  const problems = useMemo(() => findScreenProblems(widgets, tags), [tags, widgets])
  return { problems, widgets, tags }
}
