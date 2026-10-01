import type { CodeAsset } from '@/features/project-code/types'
import type { Screen } from '@/features/screens/types'
import type { DesignerWidget } from '@/features/widgets/types'
import type { UserRole, UserStatus } from '@/types/user.types'
import type { ProjectLanguage, WidgetTranslation } from './project-localization.types'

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
  publishedVersion: string | null
  screenWidth: number
  screenHeight: number
  createdAt: string
  updatedAt: string
  tagsCount: number
  defaultScreenId: string | null
  /** Permission of the signed-in user on this project. */
  accessPermission: ProjectPermission
  owner?: { id: string; displayName: string | null; username: string }
  members?: ProjectMember[]
  _count: { members: number; screens: number; tags?: number }
}

/** Snapshot served to runtime; edits after publishing do not change it. */
export interface ProjectPublication {
  id: string
  projectId: string
  sequence: number
  version: string
  createdAt: string
  snapshot: {
    project: Pick<Project, 'id' | 'name' | 'screenWidth' | 'screenHeight' | 'defaultScreenId'>
    screens: Screen[]
    widgetsByScreen: Record<string, DesignerWidget[]>
    languages: ProjectLanguage[]
    translations: WidgetTranslation[]
    codeAssets: CodeAsset[]
  }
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
