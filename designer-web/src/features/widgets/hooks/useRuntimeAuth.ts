import { createContext, useContext } from 'react'
import type { AuthActionType, AuthField } from '../constants/runtime-auth.constants'

/**
 * Sign-in of runtime accounts from the project's own screens: INPUT widgets
 * with an `authField` fill the form, buttons run LOGIN / LOGOUT / REGISTER /
 * MANAGE_ACCOUNTS actions and TEXT widgets with `textSource: "authMessage"`
 * show the outcome. Provided by the runtime and the designer preview; absent
 * on the design canvas.
 */
export interface RuntimeAuthControls {
  fields: Partial<Record<AuthField, string>>
  setField: (field: AuthField, value: string) => void
  /** Outcome of the last account action (error or information), shown by TEXT widgets. */
  message: { text: string; tone: 'error' | 'info' } | null
  /** Resolves false when the action failed (the chain stops); `message` says why. */
  run: (action: AuthActionType) => Promise<boolean>
}

export const RuntimeAuthContext = createContext<RuntimeAuthControls | null>(null)

export function useRuntimeAuth(): RuntimeAuthControls | null {
  return useContext(RuntimeAuthContext)
}
