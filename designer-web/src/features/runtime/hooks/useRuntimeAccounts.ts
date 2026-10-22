import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { runtimeKeys } from '../runtime.keys'
import { getRuntimeAccounts, updateRuntimeAccount } from '../services/runtime.service'
import type { RuntimeAccountUpdatePayload } from '../types/runtime.types'

/** Accounts of the project, inside the runtime (roles with `users.view`). */
export function useRuntimeAccounts(projectId: string, viewerKey: string) {
  return useQuery({
    queryKey: runtimeKeys.accounts(projectId, viewerKey),
    queryFn: ({ signal }) => getRuntimeAccounts(projectId, signal),
  })
}

/** Approve, lock, change role or reset the password of another account (`users.manage`). */
export function useUpdateRuntimeAccount(projectId: string, viewerKey: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, payload }: { userId: string; payload: RuntimeAccountUpdatePayload }) =>
      updateRuntimeAccount(projectId, userId, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: runtimeKeys.accounts(projectId, viewerKey) }),
  })
}
