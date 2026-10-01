import type { ChangePasswordFormValues, RegisterFormValues } from '../schemas'
import type { ChangePasswordPayload, RegisterPayload } from '../types'

/** The confirmation field is only checked in the form and is never sent. */
export function toRegisterPayload({ displayName, username, password }: RegisterFormValues): RegisterPayload {
  return { displayName, username, password }
}

export function toChangePasswordPayload({
  currentPassword,
  newPassword,
}: ChangePasswordFormValues): ChangePasswordPayload {
  return { currentPassword, newPassword }
}
