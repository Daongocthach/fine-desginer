import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { optionalText, requiredText } from '@/utils/schema.utils'

// Limits mirror CreateRoleDto on the server.
export const ROLE_CODE_MAX_LENGTH = 50
export const ROLE_NAME_MAX_LENGTH = 100
export const ROLE_DESCRIPTION_MAX_LENGTH = 500
export const ROLE_CODE_PATTERN = /^[A-Z][A-Z0-9_]*$/

export const roleSchema = z.object({
  code: requiredText(ROLE_CODE_MAX_LENGTH).regex(ROLE_CODE_PATTERN, validationMessage('roles.validation.code')),
  name: requiredText(ROLE_NAME_MAX_LENGTH, 2),
  description: optionalText(ROLE_DESCRIPTION_MAX_LENGTH),
})

export type RoleFormValues = z.input<typeof roleSchema>

/** Codes are upper case with underscores for spaces, as the server requires. */
export function normalizeRoleCode(value: string): string {
  return value.toUpperCase().replace(/\s+/g, '_')
}
