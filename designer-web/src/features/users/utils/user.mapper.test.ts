import { describe, expect, it } from 'vitest'
import { roleSchema } from '@/features/access-control/schemas'
import { toCreateRolePayload } from '@/features/access-control/utils/role.mapper'
import type { User } from '@/types/user.types'
import { createUserSchema, editUserSchema } from '../schemas'
import { toCreateUserPayload, toUpdateUserPayload, toUserFormValues } from './user.mapper'

const user: User = {
  id: 'u-1',
  username: 'operator',
  displayName: 'Line Operator',
  role: 'OPERATOR',
  status: 'INACTIVE',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
}

describe('user form', () => {
  it('requires a password only when creating', () => {
    const values = { ...toUserFormValues(user) }
    expect(editUserSchema.safeParse(values).success).toBe(true)
    expect(createUserSchema.safeParse(values).success).toBe(false)
  })

  it('validates role codes like CreateUserDto', () => {
    const result = createUserSchema.safeParse({
      ...toUserFormValues(null),
      displayName: 'Viewer',
      username: 'viewer',
      password: 'abc',
      role: 'viewer',
    })
    expect(result.error?.issues).toEqual([
      expect.objectContaining({ path: ['role'], message: 'roles.validation.code' }),
    ])
  })

  it('omits an empty password when updating and sends it when creating', () => {
    const edit = editUserSchema.parse({ ...toUserFormValues(user), displayName: ' Operator 2 ' })
    expect(toUpdateUserPayload(edit)).toEqual({
      displayName: 'Operator 2',
      username: 'operator',
      role: 'OPERATOR',
      status: 'INACTIVE',
    })
    expect(toUpdateUserPayload({ ...edit, password: 'new-pass' })).toMatchObject({ password: 'new-pass' })
    expect(
      toCreateUserPayload({ ...toUserFormValues(null), username: 'u', displayName: 'U', password: 'abc' }),
    ).toEqual({
      username: 'u',
      displayName: 'U',
      password: 'abc',
      role: 'VIEWER',
      status: 'ACTIVE',
    })
  })
})

describe('role form', () => {
  it('matches CreateRoleDto and drops an empty description', () => {
    expect(roleSchema.safeParse({ code: 'SUPERVISOR', name: 'S', description: '' }).success).toBe(false)
    const values = roleSchema.parse({ code: 'SUPERVISOR', name: 'Supervisor', description: '  ' })
    expect(toCreateRolePayload(values)).toEqual({ code: 'SUPERVISOR', name: 'Supervisor' })
  })
})
