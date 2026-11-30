import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { requiredText, secretText } from '@/utils/schema.utils'

// Limits mirror LoginDto, RegisterDto, UpdateProfileDto and ChangePasswordDto on the server.
export const USERNAME_MAX_LENGTH = 100
export const DISPLAY_NAME_MAX_LENGTH = 100
export const PASSWORD_MIN_LENGTH = 3
export const PASSWORD_MAX_LENGTH = 72

export const loginSchema = z.object({
  username: requiredText(USERNAME_MAX_LENGTH),
  password: secretText(PASSWORD_MAX_LENGTH),
  remember: z.boolean().optional(),
})

export type LoginFormValues = z.input<typeof loginSchema>

export const registerSchema = z
  .object({
    displayName: requiredText(DISPLAY_NAME_MAX_LENGTH),
    username: requiredText(USERNAME_MAX_LENGTH),
    password: secretText(PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH),
    confirmPassword: z.string().min(1, validationMessage('validation.required')),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: validationMessage('auth.passwordsDoNotMatch'),
  })

export type RegisterFormValues = z.input<typeof registerSchema>

export const profileSchema = z.object({
  displayName: requiredText(DISPLAY_NAME_MAX_LENGTH),
})

export type ProfileFormValues = z.input<typeof profileSchema>

export const changePasswordSchema = z
  .object({
    currentPassword: secretText(PASSWORD_MAX_LENGTH),
    newPassword: secretText(PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH),
    confirmPassword: z.string().min(1, validationMessage('validation.required')),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: validationMessage('auth.passwordsDoNotMatch'),
  })

export type ChangePasswordFormValues = z.input<typeof changePasswordSchema>
