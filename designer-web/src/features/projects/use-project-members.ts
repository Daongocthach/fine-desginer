import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { projectMembersApi } from '@/api/project-members.api'
import type { ProjectPermission } from './project.types'

const memberKeys = {
  members: (projectId: string) => ['projects', projectId, 'members'] as const,
  candidates: (projectId: string, username?: string) =>
    ['projects', projectId, 'member-candidates', ...(username ? [username] : [])] as const,
}

export function useProjectMembers(projectId: string, username: string) {
  const members = useQuery({
    queryKey: memberKeys.members(projectId),
    queryFn: () => projectMembersApi.list(projectId),
  })
  const candidates = useQuery({
    queryKey: memberKeys.candidates(projectId, username),
    queryFn: () => projectMembersApi.candidates(projectId, username),
    enabled: Boolean(username),
  })
  return { members, candidates }
}

export function useProjectMemberMutations(projectId: string) {
  const queryClient = useQueryClient()
  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: memberKeys.members(projectId) }),
      queryClient.invalidateQueries({ queryKey: memberKeys.candidates(projectId) }),
      queryClient.invalidateQueries({ queryKey: ['projects'] }),
    ])
  }
  const create = useMutation({
    mutationFn: (payload: { userId: string; permission: ProjectPermission }) =>
      projectMembersApi.create(projectId, payload),
    onSuccess: refresh,
  })
  const update = useMutation({
    mutationFn: ({ memberId, permission }: { memberId: string; permission: ProjectPermission }) =>
      projectMembersApi.update(projectId, memberId, permission),
    onSuccess: refresh,
  })
  const remove = useMutation({
    mutationFn: (memberId: string) => projectMembersApi.remove(projectId, memberId),
    onSuccess: refresh,
  })
  return { create, update, remove }
}
