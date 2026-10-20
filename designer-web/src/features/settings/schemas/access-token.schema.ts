import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { requiredText } from '@/utils/schema.utils'

export const ACCESS_TOKEN_NAME_MAX_LENGTH = 100
export const ACCESS_TOKEN_SCOPES = ['READ', 'WRITE'] as const
/** Lifetimes offered in the form, in days; `never` sends no expiry. */
export const ACCESS_TOKEN_EXPIRIES = ['30', '90', '365', 'never'] as const

export const accessTokenSchema = z.object({
  name: requiredText(ACCESS_TOKEN_NAME_MAX_LENGTH),
  scope: z.enum(ACCESS_TOKEN_SCOPES, validationMessage('validation.required')),
  expiry: z.enum(ACCESS_TOKEN_EXPIRIES, validationMessage('validation.required')),
})

export type AccessTokenFormValues = z.input<typeof accessTokenSchema>
