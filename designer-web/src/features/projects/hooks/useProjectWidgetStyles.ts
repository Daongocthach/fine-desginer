import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ProjectWidgetStyle } from '@/features/widgets/types'
import { projectKeys } from '../projects.keys'
import { updateProjectWidgetStyles } from '../services'
import type { Project } from '../types'

/**
 * Saves the project's named widget styles. The cached project changes at once
 * (canvas and inspector follow without waiting) and rolls back on failure. Only
 * `widgetStyles` is merged, so an open project settings form keeps its edits.
 */
export function useSaveWidgetStyles(projectId: string | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (styles: ProjectWidgetStyle[]) => {
      if (!projectId) throw new Error('No project')
      return updateProjectWidgetStyles(projectId, styles)
    },
    onMutate: (styles) => {
      if (!projectId) return undefined
      const key = projectKeys.detail(projectId)
      const previous = queryClient.getQueryData<Project>(key)?.widgetStyles
      queryClient.setQueryData<Project>(key, (project) => project && { ...project, widgetStyles: styles })
      return { previous }
    },
    onError: (_error, _styles, context) => {
      if (!projectId) return
      queryClient.setQueryData<Project>(
        projectKeys.detail(projectId),
        (project) => project && { ...project, widgetStyles: context?.previous ?? [] },
      )
    },
    onSuccess: (saved) => {
      queryClient.setQueryData<Project>(
        projectKeys.detail(saved.id),
        (project) => project && { ...project, widgetStyles: saved.widgetStyles ?? [] },
      )
    },
  })
}
