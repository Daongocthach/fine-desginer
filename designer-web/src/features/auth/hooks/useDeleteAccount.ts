import { useMutation } from '@tanstack/react-query'
import { endSession } from '@/providers/auth/session'
import { deleteAccount } from '../services'
import type { DeleteAccountPayload } from '../types'

/** Deletes the signed-in account, then ends the local session (the server already revoked it). */
export function useDeleteAccount() {
  return useMutation({
    mutationFn: async (payload: DeleteAccountPayload) => {
      await deleteAccount(payload)
      await endSession(() => Promise.resolve())
    },
  })
}
