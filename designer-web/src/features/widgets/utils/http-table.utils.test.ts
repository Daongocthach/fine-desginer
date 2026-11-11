import { describe, expect, it } from 'vitest'
import {
  filterHttpTableRows,
  httpTableCellView,
  formatHttpTableCell,
  httpTableSettings,
  httpTableSubText,
  parseHttpTablePath,
  readHttpTableValue,
} from './http-table.utils'

const user = {
  id: 3,
  username: 'Thach',
  profile: { department: 'Data' },
  roles: [
    { id: 1, code: 'SUPER_ADMIN', name: 'Super Administrator' },
    { id: 2, code: 'VIEWER', name: 'Viewer' },
  ],
  email: null,
}

describe('parseHttpTablePath', () => {
  it('reads keys and array indexes', () => {
    expect(parseHttpTablePath('roles[0].name')).toEqual(['roles', 0, 'name'])
    expect(parseHttpTablePath('profile.department')).toEqual(['profile', 'department'])
  })
})

describe('readHttpTableValue', () => {
  it('reads nested values and indexed items', () => {
    expect(readHttpTableValue(user, 'profile.department')).toBe('Data')
    expect(readHttpTableValue(user, 'roles[1].code')).toBe('VIEWER')
  })

  it('reads a key from every element of an array', () => {
    expect(readHttpTableValue(user, 'roles.name')).toEqual(['Super Administrator', 'Viewer'])
  })

  it('returns undefined for a missing path', () => {
    expect(readHttpTableValue(user, 'profile.missing.deep')).toBeUndefined()
    expect(readHttpTableValue(user, 'roles[5].name')).toBeUndefined()
  })
})

describe('formatHttpTableCell', () => {
  it('shows a dash for empty values', () => {
    expect(formatHttpTableCell(null)).toBe('—')
    expect(formatHttpTableCell(undefined)).toBe('—')
    expect(formatHttpTableCell('')).toBe('—')
  })

  it('joins arrays with commas and skips empty items', () => {
    expect(formatHttpTableCell(['Super Administrator', null, 'Viewer'])).toBe('Super Administrator, Viewer')
    expect(formatHttpTableCell([])).toBe('—')
  })

  it('formats objects as JSON and primitives as text', () => {
    expect(formatHttpTableCell({ a: 1 })).toBe('{"a":1}')
    expect(formatHttpTableCell(true)).toBe('true')
    expect(formatHttpTableCell(42)).toBe('42')
  })
})

describe('filterHttpTableRows', () => {
  const columns = [
    { title: 'User', path: 'username' },
    { title: 'Roles', path: 'roles.name' },
  ]

  it('matches any column, ignoring case', () => {
    expect(filterHttpTableRows([user], columns, 'VIEWER')).toEqual([user])
    expect(filterHttpTableRows([user], columns, 'thach')).toEqual([user])
    expect(filterHttpTableRows([user], columns, 'nobody')).toEqual([])
  })

  it('keeps every row for an empty search', () => {
    expect(filterHttpTableRows([user], columns, '   ')).toEqual([user])
  })
})

describe('httpTableSettings', () => {
  it('reads defaults for an empty config', () => {
    expect(httpTableSettings({})).toEqual({
      datasource: '',
      columns: [],
      pageSize: 10,
      refreshMs: 0,
      showSearch: true,
      showHeader: false,
      title: '',
      subtitle: '',
      headerInsetRight: 0,
      rowHeight: 0,
      fontSize: 12,
    })
  })

  it('drops columns without a path and rejects unknown page sizes and refresh rates', () => {
    const settings = httpTableSettings({
      httpDatasource: 'security_users',
      httpColumns: [{ title: 'User', path: ' username ' }, { title: 'Empty', path: '  ' }, 'bad'],
      httpPageSize: 7,
      httpRefreshMs: 1234,
      httpShowSearch: false,
    })
    expect(settings.datasource).toBe('security_users')
    expect(settings.columns).toEqual([{ title: 'User', path: 'username', kind: 'text' }])
    expect(settings.pageSize).toBe(10)
    expect(settings.refreshMs).toBe(0)
    expect(settings.showSearch).toBe(false)
  })

  it('uses the path as header when a column has no title', () => {
    expect(httpTableSettings({ httpColumns: [{ path: 'roles[0].name' }] }).columns).toEqual([
      { title: 'roles[0].name', path: 'roles[0].name', kind: 'text' },
    ])
  })
})

describe('httpTableCellView', () => {
  const user = {
    username: 'admin',
    fullName: 'System Administrator',
    isActive: true,
    lastLoginAt: '2026-11-11T06:41:39',
    roles: [{ code: 'SUPER_ADMIN' }, { code: 'VIEWER' }],
  }

  it('shows a sub line under the value when a sub path is set', () => {
    expect(httpTableCellView(user, { title: 'User', path: 'fullName', subPath: 'username' })).toEqual({
      text: 'System Administrator',
      subText: 'admin',
    })
  })

  it('shows a status pill for true and false', () => {
    expect(httpTableCellView(user, { title: 'S', path: 'isActive', kind: 'status' })).toMatchObject({
      text: 'Active',
      tone: 'ok',
    })
    expect(httpTableCellView({ isActive: false }, { title: 'S', path: 'isActive', kind: 'status' })).toMatchObject({
      text: 'Inactive',
      tone: 'bad',
    })
  })

  it('shows one badge per array item', () => {
    expect(httpTableCellView(user, { title: 'Roles', path: 'roles.code', kind: 'badge' }).badges).toEqual([
      'SUPER_ADMIN',
      'VIEWER',
    ])
    expect(httpTableCellView({ roles: [] }, { title: 'Roles', path: 'roles.code', kind: 'badge' })).toEqual({
      text: '—',
      subText: undefined,
    })
  })

  it('formats an ISO date-time in the given locale', () => {
    const view = httpTableCellView(user, { title: 'Last', path: 'lastLoginAt', kind: 'datetime' }, 'en-GB')
    expect(view.text).toMatch(/11 Nov 2026/)
  })

  it('fills a sub line template and drops parts without a value', () => {
    expect(httpTableSubText({ username: 'admin', email: 'a@x.local' }, '@{username} · {email}')).toBe('@admin · a@x.local')
    expect(httpTableSubText({ username: 'Thach', email: null }, '@{username} · {email}')).toBe('@Thach')
    expect(httpTableSubText({ username: 'Thach' }, 'username')).toBe('Thach')
  })

  it('reads the header and size settings', () => {
    const settings = httpTableSettings({ title: ' Users ', httpSubtitle: 'All', httpHeaderInsetRight: 170, rowHeight: 88, fontSize: 16 })
    expect(settings).toMatchObject({ title: 'Users', subtitle: 'All', headerInsetRight: 170, rowHeight: 88, fontSize: 16 })
    expect(httpTableSettings({}).fontSize).toBe(12)
  })
})
