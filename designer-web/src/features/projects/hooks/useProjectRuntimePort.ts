import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { projectKeys } from '../projects.keys'
import { getRuntimePort, setRuntimePort } from '../services'
import type { Project, ProjectRuntimePortConfig } from '../types'

/** Queries the assigned HTTP runtime port and valid range for a project. */
export function useProjectRuntimePort(projectId?: string) {
  return useQuery<ProjectRuntimePortConfig>({
    queryKey: projectKeys.runtimePort(projectId ?? ''),
    queryFn: ({ signal }) => getRuntimePort(projectId ?? '', signal),
    enabled: Boolean(projectId),
  })
}

/** Updates or clears the assigned runtime port and refreshes cached project lists/details. */
export function useSetProjectRuntimePort(projectIdProp?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ projectId, port }: { projectId?: string; port: number | null }) => {
      const targetId = projectId ?? projectIdProp
      if (!targetId) throw new Error('Missing projectId')
      return setRuntimePort(targetId, port)
    },
    onSuccess: (config, variables) => {
      const targetId = variables.projectId ?? projectIdProp
      if (!targetId) return
      queryClient.setQueryData(projectKeys.runtimePort(targetId), config)
      queryClient.setQueryData<Project>(projectKeys.detail(targetId), (prev) =>
        prev ? { ...prev, runtimePort: config.runtimePort } : prev,
      )
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(targetId) })
      void queryClient.invalidateQueries({ queryKey: projectKeys.list() })
    },
  })
}
