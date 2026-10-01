import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { accessControlKeys } from '@/features/access-control/access-control.keys'
import { createUser, deleteUser, listUsers, updateUser } from '../services'
import type { CreateUserPayload, UpdateUserPayload } from '../types'
import { userKeys } from '../users.keys'

export function useUsers() {
  return useQuery({ queryKey: userKeys.list(), queryFn: ({ signal }) => listUsers(signal) })
}

/** Roles show how many users they have, so they are refreshed with the users. */
function invalidateUsers(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: userKeys.all }),
    queryClient.invalidateQueries({ queryKey: accessControlKeys.all }),
  ])
}

export function useCreateUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateUserPayload) => createUser(payload),
    onSuccess: () => invalidateUsers(queryClient),
  })
}

export function useUpdateUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateUserPayload }) => updateUser(id, payload),
    onSuccess: () => invalidateUsers(queryClient),
  })
}

export function useDeleteUser() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => deleteUser(id),
    onSuccess: () => invalidateUsers(queryClient),
  })
}
