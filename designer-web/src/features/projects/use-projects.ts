import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { projectsApi } from '@/api/projects.api'
import type { ProjectPayload } from './project.types'

export const projectKeys = {
  all: ['projects'] as const,
  detail: (id: string) => ['projects', id] as const,
}

export function useProjects() {
  return useQuery({ queryKey: projectKeys.all, queryFn: projectsApi.list })
}

export function useProject(projectId?: string) {
  return useQuery({
    queryKey: projectKeys.detail(projectId ?? ''),
    queryFn: () => projectsApi.get(projectId!),
    enabled: Boolean(projectId),
  })
}

export function useProjectPublication(projectId?: string) {
  return useQuery({
    queryKey: [...projectKeys.detail(projectId ?? ''), 'publication'],
    queryFn: () => projectsApi.publication(projectId!),
    enabled: Boolean(projectId),
  })
}

export function useProjectMutations() {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: projectKeys.all })

  const create = useMutation({
    mutationFn: (payload: ProjectPayload) => projectsApi.create(payload),
    onSuccess: refresh,
  })
  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<ProjectPayload> }) => projectsApi.update(id, payload),
    onSuccess: (project) => {
      queryClient.setQueryData(projectKeys.detail(project.id), project)
      void refresh()
    },
  })
  const publish = useMutation({
    mutationFn: projectsApi.publish,
    onSuccess: (project) => {
      queryClient.setQueryData(projectKeys.detail(project.id), project)
      void refresh()
    },
  })
  const uploadThumbnail = useMutation({
    mutationFn: ({ id, image }: { id: string; image: File }) => projectsApi.uploadThumbnail(id, image),
    onSuccess: (project) => {
      queryClient.setQueryData(projectKeys.detail(project.id), project)
      void refresh()
    },
  })
  const remove = useMutation({ mutationFn: projectsApi.remove, onSuccess: refresh })

  return { create, update, publish, uploadThumbnail, remove }
}
