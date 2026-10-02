import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { optionalText, requiredText, secretText } from '@/utils/schema.utils'

// Limits mirror the runtime DTOs on the server.
export const RUNTIME_USERNAME_MIN_LENGTH = 3
export const RUNTIME_USERNAME_MAX_LENGTH = 100
export const RUNTIME_DISPLAY_NAME_MAX_LENGTH = 150
export const RUNTIME_PASSWORD_MIN_LENGTH = 6
export const RUNTIME_PASSWORD_MAX_LENGTH = 72
export const RUNTIME_ROLE_NAME_MAX_LENGTH = 100
export const RUNTIME_ROLE_CODE_MAX_LENGTH = 50

const USERNAME_PATTERN = /^[A-Za-z0-9._-]+$/
const ROLE_CODE_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/

const runtimeUsername = requiredText(RUNTIME_USERNAME_MAX_LENGTH, RUNTIME_USERNAME_MIN_LENGTH).regex(
  USERNAME_PATTERN,
  validationMessage('runtime.validation.username'),
)

export const runtimeLoginSchema = z.object({
  username: requiredText(RUNTIME_USERNAME_MAX_LENGTH),
  password: secretText(RUNTIME_PASSWORD_MAX_LENGTH),
})
export type RuntimeLoginFormValues = z.input<typeof runtimeLoginSchema>

export const runtimeRegisterSchema = z
  .object({
    displayName: requiredText(RUNTIME_DISPLAY_NAME_MAX_LENGTH),
    username: runtimeUsername,
    password: secretText(RUNTIME_PASSWORD_MAX_LENGTH, RUNTIME_PASSWORD_MIN_LENGTH),
    confirmPassword: z.string().min(1, validationMessage('validation.required')),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: validationMessage('auth.passwordsDoNotMatch'),
  })
export type RuntimeRegisterFormValues = z.input<typeof runtimeRegisterSchema>

export const runtimeUserCreateSchema = z.object({
  username: runtimeUsername,
  displayName: optionalText(RUNTIME_DISPLAY_NAME_MAX_LENGTH),
  password: secretText(RUNTIME_PASSWORD_MAX_LENGTH, RUNTIME_PASSWORD_MIN_LENGTH),
  roleId: z.string().min(1, validationMessage('validation.required')),
})
export type RuntimeUserCreateFormValues = z.input<typeof runtimeUserCreateSchema>

export const runtimeRoleCreateSchema = z.object({
  name: requiredText(RUNTIME_ROLE_NAME_MAX_LENGTH),
  code: requiredText(RUNTIME_ROLE_CODE_MAX_LENGTH).regex(
    ROLE_CODE_PATTERN,
    validationMessage('runtime.validation.roleCode'),
  ),
  canWrite: z.boolean(),
})
export type RuntimeRoleCreateFormValues = z.input<typeof runtimeRoleCreateSchema>
