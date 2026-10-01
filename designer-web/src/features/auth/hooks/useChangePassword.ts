import { useMutation } from '@tanstack/react-query'
import { changePassword } from '../services'
import type { ChangePasswordPayload } from '../types'

export function useChangePassword() {
  return useMutation({ mutationFn: (payload: ChangePasswordPayload) => changePassword(payload) })
}
