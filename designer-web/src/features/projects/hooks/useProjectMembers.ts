import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { projectKeys } from '../projects.keys'
import {
  addProjectMember,
  findMemberCandidates,
  listProjectMembers,
  removeProjectMember,
  updateProjectMember,
} from '../services'
import type { ProjectPermission } from '../types'

export function useProjectMembers(projectId: string) {
  return useQuery({
    queryKey: projectKeys.members(projectId),
    queryFn: ({ signal }) => listProjectMembers(projectId, signal),
  })
}

/** Users matching `username` that could be added to the project. */
export function useMemberCandidates(projectId: string, username: string) {
  return useQuery({
    queryKey: projectKeys.memberCandidates(projectId, username),
    queryFn: ({ signal }) => findMemberCandidates(projectId, username, signal),
    enabled: Boolean(username),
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
    mutationFn: (payload: { userId: string; permission: ProjectPermission }) => addProjectMember(projectId, payload),
    onSuccess: invalidate,
  })
}

export function useUpdateProjectMember(projectId: string) {
  const invalidate = useInvalidateMembers(projectId)
  return useMutation({
    mutationFn: ({ memberId, permission }: { memberId: string; permission: ProjectPermission }) =>
      updateProjectMember(projectId, memberId, permission),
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
