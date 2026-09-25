import type { UserRole, UserStatus } from '../../types/user.types'

export type ProjectStatusType = 'STOPPED' | 'RUNNING'
export type ProjectPermission = 'VIEW' | 'EDIT' | 'ADMIN'

export interface Project {
  id: string
  code: string
  name: string
  description: string | null
  thumbnailUrl: string | null
  ownerId: string
  status: ProjectStatusType
  publishedAt: string | null
  screenWidth: number
  screenHeight: number
  createdAt: string
  updatedAt: string
  tagsCount: number
  defaultScreenId: string | null
  accessPermission: ProjectPermission
  owner?: { id: string; displayName: string | null; username: string }
  members?: ProjectMember[]
  _count: { members: number; gateways: number; screens: number; tags?: number }
}

export interface ProjectPayload {
  name: string
  code?: string
  description?: string
  status?: ProjectStatusType
  thumbnailUrl?: string
  screenWidth?: number
  screenHeight?: number
}

export interface ProjectMemberUser {
  id: string
  username: string
  displayName: string | null
  role: UserRole
  status: UserStatus
}

export interface ProjectMember {
  id: string
  projectId: string
  userId: string
  permission: ProjectPermission
  createdAt: string
  user: ProjectMemberUser
}

export type ProjectMemberCandidate = ProjectMemberUser
