import { useCallback } from 'react'
import { establishSession } from '@/providers/auth/session'
import { login } from '../services'
import type { LoginPayload } from '../types'

/**
 * Signs in and replaces the current session. Pending state comes from the
 * calling form (`formState.isSubmitting`): the transition clears the query and
 * mutation caches, so it cannot be tracked by a cached mutation.
 */
export function useLogin() {
  return useCallback((payload: LoginPayload) => establishSession(() => login(payload)), [])
}
