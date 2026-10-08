import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { projectKeys } from '../projects.keys'
import {
  addProjectMember,
  findMemberCandidates,
  listProjectMembers,
  removeProjectMember,
  updateProjectMember,
} from '../services'
import type { AddProjectMemberPayload, UpdateProjectMemberPayload } from '../types'

export function useProjectMembers(projectId: string) {
  return useQuery({
    queryKey: projectKeys.members(projectId),
    queryFn: ({ signal }) => listProjectMembers(projectId, signal),
  })
}

/** Active users that could be added to the project; `search` narrows by username or display name. */
export function useMemberCandidates(projectId: string, search: string, enabled = true) {
  return useQuery({
    queryKey: projectKeys.memberCandidates(projectId, search),
    queryFn: ({ signal }) => findMemberCandidates(projectId, search, signal),
    enabled,
    placeholderData: (previous) => previous,
  })
}

/** Member changes affect the candidate list and the member avatars of the project list. */
function useInvalidateMembers(projectId: string) {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: projectKeys.members(projectId) }),
      queryClient.invalidateQueries({ queryKey: projectKeys.memberCandidates(projectId) }),
      queryClient.invalidateQueries({ queryKey: projectKeys.list() }),
    ])
}

export function useAddProjectMember(projectId: string) {
  const invalidate = useInvalidateMembers(projectId)
  return useMutation({
    mutationFn: (payload: AddProjectMemberPayload) => addProjectMember(projectId, payload),
    onSuccess: invalidate,
  })
}

export function useUpdateProjectMember(projectId: string) {
  const invalidate = useInvalidateMembers(projectId)
  return useMutation({
    mutationFn: ({ memberId, ...payload }: UpdateProjectMemberPayload & { memberId: string }) =>
      updateProjectMember(projectId, memberId, payload),
    onSuccess: invalidate,
  })
}

export function useRemoveProjectMember(projectId: string) {
  const invalidate = useInvalidateMembers(projectId)
  return useMutation({
    mutationFn: (memberId: string) => removeProjectMember(projectId, memberId),
    onSuccess: invalidate,
  })
}
