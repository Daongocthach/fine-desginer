import { describe, expect, it } from 'vitest'
import { canTogglePermission } from './permission-matrix.utils'

const manager = { role: 'MANAGER', permissions: ['roles.manage', 'projects.create'] }

describe('canTogglePermission', () => {
  it('never changes the ADMIN role', () => {
    expect(canTogglePermission({ role: 'ADMIN' }, 'ADMIN', 'users.manage', true)).toBe(false)
  })

  it('lets system ADMINs change every other role', () => {
    expect(canTogglePermission({ role: 'ADMIN' }, 'ENGINEER', 'users.manage', false)).toBe(true)
  })

  it('refuses changes to the signed-in user’s own role', () => {
    expect(canTogglePermission(manager, 'MANAGER', 'projects.create', true)).toBe(false)
  })

  it('grants only permissions the user holds, but always allows removing', () => {
    expect(canTogglePermission(manager, 'ENGINEER', 'projects.create', false)).toBe(true)
    expect(canTogglePermission(manager, 'ENGINEER', 'users.manage', false)).toBe(false)
    expect(canTogglePermission(manager, 'ENGINEER', 'users.manage', true)).toBe(true)
  })
})
