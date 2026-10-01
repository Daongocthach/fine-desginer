import { useCallback } from 'react'
import { establishSession } from '@/providers/auth/session'
import { register } from '../services'
import type { RegisterPayload } from '../types'

/** Creates an account and signs in with it. See `useLogin` for pending state. */
export function useRegister() {
  return useCallback((payload: RegisterPayload) => establishSession(() => register(payload)), [])
}
