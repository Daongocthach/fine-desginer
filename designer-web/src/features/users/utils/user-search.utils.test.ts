import { describe, expect, it } from 'vitest'
import type { User } from '@/types/user.types'
import { filterUsers } from './user-search.utils'

const user = (id: string, role: string, status: User['status'], displayName = id): User => ({
  id,
  username: `${id}.user`,
  displayName,
  role,
  status,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

const USERS = [
  user('an', 'ADMIN', 'ACTIVE', 'Nguyễn Văn An'),
  user('binh', 'ENGINEER', 'ACTIVE', 'Trần Thị Bình'),
  user('cuong', 'ENGINEER', 'INACTIVE', 'Lê Minh Cường'),
]
const NONE = { query: '', status: '', role: '' } as const

describe('filterUsers', () => {
  it('returns everyone without filters', () => {
    expect(filterUsers(USERS, NONE)).toHaveLength(3)
  })

  it('matches name, username or role ignoring case', () => {
    expect(filterUsers(USERS, { ...NONE, query: 'bình' }).map((u) => u.id)).toEqual(['binh'])
    expect(filterUsers(USERS, { ...NONE, query: 'CUONG.USER' }).map((u) => u.id)).toEqual(['cuong'])
  })

  it('combines the status and role filters', () => {
    expect(filterUsers(USERS, { ...NONE, status: 'ACTIVE', role: 'ENGINEER' }).map((u) => u.id)).toEqual(['binh'])
    expect(filterUsers(USERS, { ...NONE, status: 'INACTIVE' }).map((u) => u.id)).toEqual(['cuong'])
  })
})
