import { describe, expect, it } from 'vitest'
import { clearWidgetRoles, isWidgetRoleRestricted, toggleWidgetRole, widgetAllowedRoleIds } from './widget-access.utils'

const ROLES = ['viewer', 'operator', 'supervisor']

describe('widget access utils', () => {
  it('treats a widget without access config as visible to every role', () => {
    expect(widgetAllowedRoleIds({})).toBeUndefined()
    expect(isWidgetRoleRestricted({ text: 'A' })).toBe(false)
  })

  it('unticking a role from the default lists the remaining roles', () => {
    expect(toggleWidgetRole({}, ROLES, 'viewer', false)).toEqual({
      access: { allowedRoleIds: ['operator', 'supervisor'] },
    })
  })

  it('ticking every role again removes the restriction', () => {
    const config = { access: { allowedRoleIds: ['operator', 'supervisor'] } }
    expect(toggleWidgetRole(config, ROLES, 'viewer', true)).toEqual({ access: undefined })
  })

  it('drops ids of deleted roles and keeps other access settings', () => {
    const config = { access: { allowedRoleIds: ['operator', 'deleted-role'], note: 'x' } }
    expect(toggleWidgetRole(config, ROLES, 'supervisor', true)).toEqual({
      access: { allowedRoleIds: ['operator', 'supervisor'], note: 'x' },
    })
    expect(clearWidgetRoles(config)).toEqual({ access: { note: 'x' } })
  })

  it('allows hiding a widget from every role', () => {
    const config = { access: { allowedRoleIds: ['operator'] } }
    expect(toggleWidgetRole(config, ROLES, 'operator', false)).toEqual({ access: { allowedRoleIds: [] } })
  })
})
