import { describe, expect, it } from 'vitest'
import { toChangePasswordPayload, toRegisterPayload } from '../utils/auth.mapper'
import { changePasswordSchema, loginSchema, profileSchema, registerSchema } from './auth.schema'

describe('auth schemas', () => {
  it('trims the username but keeps password characters as typed', () => {
    expect(loginSchema.parse({ username: '  admin ', password: ' secret ' })).toEqual({
      username: 'admin',
      password: ' secret ',
    })
  })

  it('requires both login fields and stores translation keys as messages', () => {
    const result = loginSchema.safeParse({ username: '   ', password: '' })
    expect(result.error?.issues.map((issue) => issue.message)).toEqual(['validation.required', 'validation.required'])
  })

  it('applies the server length limits of RegisterDto', () => {
    const result = registerSchema.safeParse({
      displayName: 'x'.repeat(101),
      username: 'engineer',
      password: 'ab',
      confirmPassword: 'ab',
    })
    const issues = Object.fromEntries(result.error?.issues.map((issue) => [issue.path[0], issue.message]) ?? [])
    expect(issues.displayName).toBe('validation.maxLength|{"max":100}')
    expect(issues.password).toBe('validation.minLength|{"min":3}')
  })

  it('reports a mismatched confirmation on the confirmation field', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: 'old',
      newPassword: 'new-secret',
      confirmPassword: 'other',
    })
    expect(result.error?.issues).toEqual([
      expect.objectContaining({ path: ['confirmPassword'], message: 'auth.passwordsDoNotMatch' }),
    ])
  })

  it('rejects a blank display name', () => {
    expect(profileSchema.safeParse({ displayName: '   ' }).success).toBe(false)
  })
})

describe('auth payload mapping', () => {
  it('never sends the password confirmation', () => {
    expect(toRegisterPayload({ displayName: 'A', username: 'a', password: 'abc', confirmPassword: 'abc' })).toEqual({
      displayName: 'A',
      username: 'a',
      password: 'abc',
    })
    expect(toChangePasswordPayload({ currentPassword: 'x', newPassword: 'yyy', confirmPassword: 'yyy' })).toEqual({
      currentPassword: 'x',
      newPassword: 'yyy',
    })
  })
})
