import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { screenKeys } from '@/features/screens/screens.keys'
import { projectKeys } from '../projects.keys'
import {
  createProject,
  deleteProject,
  getProject,
  getProjectPublication,
  listProjects,
  publishProject,
  setProjectArchived,
  updateProject,
  uploadProjectThumbnail,
} from '../services'
import type { Project, ProjectPayload } from '../types'

export function useProjects() {
  return useQuery({ queryKey: projectKeys.list(), queryFn: ({ signal }) => listProjects(signal) })
}

/** `refetchInterval` keeps the project fresh while the tab is visible (polling pauses in the background). */
export function useProject(projectId?: string, { refetchInterval }: { refetchInterval?: number } = {}) {
  return useQuery({
    queryKey: projectKeys.detail(projectId ?? ''),
    queryFn: ({ signal }) => getProject(projectId ?? '', signal),
    enabled: Boolean(projectId),
    refetchInterval,
  })
}

/** The snapshot runtime serves; changes only when the project is published again. */
export function useProjectPublication(projectId?: string) {
  return useQuery({
    queryKey: projectKeys.publication(projectId ?? ''),
    queryFn: ({ signal }) => getProjectPublication(projectId ?? '', signal),
    enabled: Boolean(projectId),
  })
}

/** Stores the server's copy of the project, then refreshes lists and nested project data. */
function applySavedProject(queryClient: QueryClient, project: Project) {
  queryClient.setQueryData(projectKeys.detail(project.id), project)
  void queryClient.invalidateQueries({ queryKey: screenKeys.project(project.id) })
  return queryClient.invalidateQueries({ queryKey: projectKeys.all })
}

export function useCreateProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: ProjectPayload) => createProject(payload),
    onSuccess: (project) => applySavedProject(queryClient, project),
  })
}

export function useUpdateProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<ProjectPayload> }) => updateProject(id, payload),
    onSuccess: (project) => applySavedProject(queryClient, project),
  })
}

/**
 * Publishing queues a release build; the response carries the release (QUEUED)
 * to follow with `useReleaseBuild`. Runtime keeps the current release until it is READY.
 */
export function usePublishProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => publishProject(id),
    onSuccess: ({ release, ...project }) => {
      queryClient.setQueryData(projectKeys.release(project.id, release.id), release)
      return applySavedProject(queryClient, project)
    },
  })
}

export function useUploadProjectThumbnail() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, image }: { id: string; image: File }) => uploadProjectThumbnail(id, image),
    onSuccess: (project) => applySavedProject(queryClient, project),
  })
}

export function useDeleteProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteProject(id),
    onSuccess: (_project, id) => {
      queryClient.removeQueries({ queryKey: projectKeys.detail(id) })
      return queryClient.invalidateQueries({ queryKey: projectKeys.list() })
    },
  })
}

/** Archives (`archived: true`) or restores a project. */
export function useSetProjectArchived() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) => setProjectArchived(id, archived),
    onSuccess: (project) => applySavedProject(queryClient, project),
  })
}
