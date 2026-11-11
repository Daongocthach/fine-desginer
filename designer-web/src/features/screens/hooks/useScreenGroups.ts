import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { screenKeys } from '../screens.keys'
import {
  createScreenGroup,
  deleteScreenGroup,
  listScreenGroups,
  saveScreenLayout,
  updateScreenGroup,
} from '../services'
import type { Screen, ScreenGroup, ScreenLayoutPayload } from '../types'

export function useScreenGroups(projectId?: string) {
  return useQuery({
    queryKey: screenKeys.groups(projectId ?? ''),
    queryFn: ({ signal }) => listScreenGroups(projectId ?? '', signal),
    enabled: Boolean(projectId),
  })
}

export function useCreateScreenGroup(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: { name: string; parentId?: string | null }) => createScreenGroup(projectId, body),
    onSuccess: (group) => {
      queryClient.setQueryData<ScreenGroup[]>(screenKeys.groups(projectId), (old) =>
        old ? [...old.filter((item) => item.id !== group.id), group] : [group],
      )
    },
  })
}

export function useUpdateScreenGroup(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ groupId, ...body }: { groupId: string; name?: string; collapsed?: boolean }) =>
      updateScreenGroup(projectId, groupId, body),
    onSuccess: (group) => {
      queryClient.setQueryData<ScreenGroup[]>(screenKeys.groups(projectId), (old) =>
        old?.map((item) => (item.id === group.id ? group : item)),
      )
    },
  })
}

/** Deleting a group ungroups its screens on the server, so the screen list is refreshed too. */
export function useDeleteScreenGroup(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (groupId: string) => deleteScreenGroup(projectId, groupId),
    onSuccess: (_result, groupId) => {
      queryClient.setQueryData<ScreenGroup[]>(screenKeys.groups(projectId), (old) =>
        old?.filter((item) => item.id !== groupId),
      )
      queryClient.setQueryData<Screen[]>(screenKeys.project(projectId), (old) =>
        old?.map((item) => (item.groupId === groupId ? { ...item, groupId: null } : item)),
      )
      void queryClient.invalidateQueries({ queryKey: screenKeys.project(projectId) })
    },
  })
}

/** Applies the arrangement optimistically; rolls back and refetches when the server refuses it. */
export function useSaveScreenLayout(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: ScreenLayoutPayload) => saveScreenLayout(projectId, payload),
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: screenKeys.project(projectId) })
      await queryClient.cancelQueries({ queryKey: screenKeys.groups(projectId) })
      const previousScreens = queryClient.getQueryData<Screen[]>(screenKeys.project(projectId))
      const previousGroups = queryClient.getQueryData<ScreenGroup[]>(screenKeys.groups(projectId))
      const screenPlan = new Map(payload.screens.map((item) => [item.id, item]))
      const groupPlan = new Map(payload.groups.map((item) => [item.id, item]))
      queryClient.setQueryData<Screen[]>(screenKeys.project(projectId), (old) =>
        old?.map((screen) => {
          const plan = screenPlan.get(screen.id)
          return plan ? { ...screen, groupId: plan.groupId, sortOrder: plan.sortOrder } : screen
        }),
      )
      queryClient.setQueryData<ScreenGroup[]>(screenKeys.groups(projectId), (old) =>
        old?.map((group) => {
          const plan = groupPlan.get(group.id)
          return plan ? { ...group, parentId: plan.parentId, sortOrder: plan.sortOrder } : group
        }),
      )
      return { previousScreens, previousGroups }
    },
    onError: (_error, _payload, context) => {
      if (context?.previousScreens) queryClient.setQueryData(screenKeys.project(projectId), context.previousScreens)
      if (context?.previousGroups) queryClient.setQueryData(screenKeys.groups(projectId), context.previousGroups)
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: screenKeys.project(projectId) })
      void queryClient.invalidateQueries({ queryKey: screenKeys.groups(projectId) })
    },
  })
}
