import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { requiredText, secretText } from '@/utils/schema.utils'

// Limits mirror CreateUserDto / UpdateUserDto on the server.
export const USER_NAME_MAX_LENGTH = 100
export const USER_PASSWORD_MIN_LENGTH = 3
export const USER_PASSWORD_MAX_LENGTH = 72
const ROLE_CODE_PATTERN = /^[A-Z][A-Z0-9_]*$/

const baseUserSchema = {
  displayName: requiredText(USER_NAME_MAX_LENGTH),
  username: requiredText(USER_NAME_MAX_LENGTH),
  role: z
    .string()
    .min(1, validationMessage('validation.required'))
    .max(50, validationMessage('validation.maxLength', { max: 50 }))
    .regex(ROLE_CODE_PATTERN, validationMessage('roles.validation.code')),
  status: z.enum(['ACTIVE', 'INACTIVE']),
}

/** Lower-case letters, digits and dots, no diacritics (only checked for new users). */
const USERNAME_PATTERN = /^[a-z0-9.]+$/

/** A new user needs a password and a plain username. */
export const createUserSchema = z.object({
  ...baseUserSchema,
  username: requiredText(USER_NAME_MAX_LENGTH).refine((username) => USERNAME_PATTERN.test(username), {
    message: validationMessage('users.validation.username'),
  }),
  password: secretText(USER_PASSWORD_MAX_LENGTH, USER_PASSWORD_MIN_LENGTH),
})

/** When editing, an empty password keeps the current one. */
export const editUserSchema = z.object({
  ...baseUserSchema,
  password: z.union([z.literal(''), secretText(USER_PASSWORD_MAX_LENGTH, USER_PASSWORD_MIN_LENGTH)]),
})

export type UserFormValues = z.input<typeof createUserSchema>
