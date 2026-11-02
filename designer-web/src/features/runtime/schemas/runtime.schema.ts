import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { optionalText, requiredText, secretText } from '@/utils/schema.utils'
import { RUNTIME_PERMISSIONS } from '../constants/runtime.constants'

// Limits mirror the runtime DTOs on the server.
export const RUNTIME_EMPLOYEE_CODE_MAX_LENGTH = 50
export const RUNTIME_ORGANIZATION_MAX_LENGTH = 150
export const RUNTIME_PASSWORD_MIN_LENGTH = 6
export const RUNTIME_PASSWORD_MAX_LENGTH = 72
export const RUNTIME_ROLE_NAME_MAX_LENGTH = 100
export const RUNTIME_ROLE_CODE_MAX_LENGTH = 50

const EMPLOYEE_CODE_PATTERN = /^\s*[A-Za-z0-9._-]+\s*$/
const ROLE_CODE_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/

const employeeCode = requiredText(RUNTIME_EMPLOYEE_CODE_MAX_LENGTH).regex(
  EMPLOYEE_CODE_PATTERN,
  validationMessage('runtime.validation.employeeCode'),
)

export const runtimeLoginSchema = z.object({
  employeeCode: requiredText(RUNTIME_EMPLOYEE_CODE_MAX_LENGTH),
  password: secretText(RUNTIME_PASSWORD_MAX_LENGTH),
})
export type RuntimeLoginFormValues = z.input<typeof runtimeLoginSchema>

export const runtimeRegisterSchema = z
  .object({
    employeeCode,
    department: requiredText(RUNTIME_ORGANIZATION_MAX_LENGTH),
    workshop: requiredText(RUNTIME_ORGANIZATION_MAX_LENGTH),
    password: secretText(RUNTIME_PASSWORD_MAX_LENGTH, RUNTIME_PASSWORD_MIN_LENGTH),
    confirmPassword: z.string().min(1, validationMessage('validation.required')),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: validationMessage('auth.passwordsDoNotMatch'),
  })
export type RuntimeRegisterFormValues = z.input<typeof runtimeRegisterSchema>

export const runtimeUserCreateSchema = z.object({
  employeeCode,
  department: optionalText(RUNTIME_ORGANIZATION_MAX_LENGTH),
  workshop: optionalText(RUNTIME_ORGANIZATION_MAX_LENGTH),
  password: secretText(RUNTIME_PASSWORD_MAX_LENGTH, RUNTIME_PASSWORD_MIN_LENGTH),
  roleId: z.string().min(1, validationMessage('validation.required')),
})
export const runtimeUserEditSchema = runtimeUserCreateSchema.extend({
  password: z.union([z.literal(''), secretText(RUNTIME_PASSWORD_MAX_LENGTH, RUNTIME_PASSWORD_MIN_LENGTH)]),
})
export type RuntimeUserCreateFormValues = z.input<typeof runtimeUserCreateSchema>

export const runtimeRoleCreateSchema = z.object({
  name: requiredText(RUNTIME_ROLE_NAME_MAX_LENGTH),
  code: requiredText(RUNTIME_ROLE_CODE_MAX_LENGTH).regex(
    ROLE_CODE_PATTERN,
    validationMessage('runtime.validation.roleCode'),
  ),
  permissions: z.array(z.enum(RUNTIME_PERMISSIONS)),
})
export type RuntimeRoleCreateFormValues = z.input<typeof runtimeRoleCreateSchema>
