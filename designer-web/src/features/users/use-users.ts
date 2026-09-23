import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { usersApi } from '@/api/users.api'
import type { CreateUserPayload, UpdateUserPayload } from '@/types/user.types'

const userKeys = { all: ['users'] as const }

export function useUsers() {
  return useQuery({ queryKey: userKeys.all, queryFn: usersApi.findAll })
}

export function useUserMutations() {
  const queryClient = useQueryClient()
  const refresh = () => queryClient.invalidateQueries({ queryKey: userKeys.all })
  const create = useMutation({
    mutationFn: (payload: CreateUserPayload) => usersApi.create(payload),
    onSuccess: refresh,
  })
  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateUserPayload }) => usersApi.update(id, payload),
    onSuccess: refresh,
  })
  const remove = useMutation({ mutationFn: usersApi.remove, onSuccess: refresh })
  return { create, update, remove }
}
