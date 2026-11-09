import { describe, expect, it } from 'vitest'
import type { User } from '@/types/user.types'
import type { Project } from '../types'
import { canAddProjectMembers, canManageProject } from './project-list.utils'

const at = '2026-01-01T00:00:00.000Z'
const user: User = {
  id: 'u-1',
  username: 'custom',
  displayName: 'Custom Role',
  role: 'SUPERVISOR',
  status: 'ACTIVE',
  createdAt: at,
  updatedAt: at,
}

function project(extra: Partial<Project>): Project {
  return {
    id: 'p-1',
    code: 'P1',
    name: 'Line 1',
    description: null,
    thumbnailUrl: null,
    ownerId: 'u-owner',
    status: 'STOPPED',
    publishedAt: null,
    publishedVersion: null,
    runtimePort: null,
    screenWidth: 1920,
    screenHeight: 1080,
    createdAt: at,
    updatedAt: at,
    tagsCount: 0,
    defaultScreenId: null,
    accessPermission: 'VIEW',
    _count: { members: 1, screens: 0 },
    ...extra,
  }
}

// The server computes `accessPermission` and `canManageMembers` (read-only accounts capped to VIEW).
describe('project list permissions', () => {
  it('follows the server ADMIN access, whatever the system role', () => {
    expect(canManageProject(user, project({ accessPermission: 'ADMIN' }))).toBe(true)
    expect(canManageProject(user, project({ accessPermission: 'EDIT' }))).toBe(false)
  })

  it('does not treat the owner as ADMIN once the server caps the account', () => {
    expect(canManageProject({ ...user, id: 'u-owner' }, project({ accessPermission: 'VIEW' }))).toBe(false)
  })

  it('lets flagged members add members', () => {
    expect(canAddProjectMembers(user, project({ canManageMembers: true }))).toBe(true)
    expect(canAddProjectMembers(user, project({}))).toBe(false)
    expect(canAddProjectMembers(null, project({ accessPermission: 'ADMIN' }))).toBe(false)
  })
})
