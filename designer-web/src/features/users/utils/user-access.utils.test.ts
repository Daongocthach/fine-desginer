import { describe, expect, it } from 'vitest'
import type { AccessRole } from '@/features/access-control'
import { manageableRoleCodes } from './user-access.utils'

function role(code: string, permissionIds: string[]): AccessRole {
  const at = '2026-01-01T00:00:00.000Z'
  return {
    id: code,
    code,
    name: code,
    description: null,
    isSystem: false,
    userCount: 0,
    permissionIds,
    createdAt: at,
    updatedAt: at,
  }
}

const roles = [
  role('ADMIN', ['users', 'roles', 'projects']),
  role('MANAGER', ['users', 'projects']),
  role('ENGINEER', ['projects']),
  role('AUDITOR', ['audit']),
]

describe('manageableRoleCodes', () => {
  it('lets system ADMINs manage every role', () => {
    expect([...manageableRoleCodes({ role: 'ADMIN' }, roles)]).toEqual(['ADMIN', 'MANAGER', 'ENGINEER', 'AUDITOR'])
  })

  it('limits others to roles within their own permissions, never ADMIN', () => {
    expect([...manageableRoleCodes({ role: 'MANAGER' }, roles)]).toEqual(['MANAGER', 'ENGINEER'])
  })

  it('manages nothing without a signed-in user', () => {
    expect(manageableRoleCodes(null, roles).size).toBe(0)
  })
})
