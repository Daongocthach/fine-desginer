import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { codeKeys } from '../project-code.keys'
import { getProjectStartup, runProjectStartup, updateProjectStartup } from '../services'
import type { ProjectStartup } from '../types'

/** How often the card refreshes while a run is going, and while the project runs (a start may begin one). */
export const STARTUP_RUNNING_REFRESH_MS = 2_000
export const STARTUP_PROJECT_RUNNING_REFRESH_MS = 5_000

export function useProjectStartup(projectId: string, projectRunning: boolean) {
  return useQuery({
    queryKey: codeKeys.startup(projectId),
    queryFn: ({ signal }) => getProjectStartup(projectId, signal),
    enabled: Boolean(projectId),
    refetchInterval: (query) =>
      query.state.data?.run?.status === 'RUNNING'
        ? STARTUP_RUNNING_REFRESH_MS
        : projectRunning
          ? STARTUP_PROJECT_RUNNING_REFRESH_MS
          : false,
  })
}

export function useUpdateProjectStartup(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { scriptId: string | null; function: string | null }) => updateProjectStartup(projectId, input),
    onSuccess: (data) => {
      queryClient.setQueryData<ProjectStartup>(codeKeys.startup(projectId), data)
      // The startup function shows among the script's usages.
      void queryClient.invalidateQueries({ queryKey: codeKeys.project(projectId), exact: true })
    },
  })
}

export function useRunProjectStartup(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => runProjectStartup(projectId),
    onSuccess: (data) => queryClient.setQueryData<ProjectStartup>(codeKeys.startup(projectId), data),
  })
}
