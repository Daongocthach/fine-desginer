import type { CodeAsset } from '@/features/project-code/types'
import type { EventHandler } from '@/features/event-handlers/types'
import type { Screen } from '@/features/screens/types'
import type { DesignerWidget, ProjectHmiTheme } from '@/features/widgets/types'
import type { UserRole, UserStatus } from '@/types/user.types'
import type { ProjectGlossaryTerm, ProjectLanguage, WidgetTranslation } from './project-localization.types'
import type { ProjectRelease, ProjectReleaseSummary } from './release.types'

export type ProjectStatusType = 'STOPPED' | 'RUNNING'

export type ProjectPermission = 'VIEW' | 'EDIT' | 'ADMIN'

export type ProjectScreenTheme = 'light' | 'dark'

export interface Project {
  id: string
  code: string
  name: string
  description: string | null
  thumbnailUrl: string | null
  ownerId: string
  status: ProjectStatusType
  publishedAt: string | null
  /** When the project was archived (hidden from the main list); null when it is not archived. */
  archivedAt?: string | null
  /** Version runtime serves (null until a release is READY). */
  publishedVersion: string | null
  /** Dedicated HTTP runtime port (null if unassigned or disabled). */
  runtimePort: number | null
  /** Latest release with its build status; QUEUED/BUILDING while a publish runs. */
  latestRelease?: ProjectReleaseSummary | null
  screenWidth: number
  screenHeight: number
  /** Theme of screens without their own (absent before the setting existed: light). */
  screenTheme?: ProjectScreenTheme
  /** Background of screens without their own colour; null: the theme's default. */
  screenBackground?: string | null
  /** Uploaded favicon of the runtime; null: the FinePro logo. */
  runtimeFaviconUrl?: string | null
  /** SIMULATOR tags keep changing on the runtime (absent/false: they rest at their initial value there). */
  runtimeSimulation?: boolean
  /** Widget theme of the project (accent, font, corners, light/dark colours); null: built-in. */
  hmiTheme?: ProjectHmiTheme | null
  createdAt: string
  updatedAt: string
  tagsCount: number
  defaultScreenId: string | null
  /** Permission of the signed-in user on this project. */
  accessPermission: ProjectPermission
  /** Whether the signed-in user may add members (project ADMIN or flagged member). */
  canManageMembers?: boolean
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
    /** `loginScreenId`: the project's sign-in screen, when the viewer may open it (runtime only). */
    project: Pick<
      Project,
      | 'id'
      | 'name'
      | 'screenWidth'
      | 'screenHeight'
      | 'screenTheme'
      | 'screenBackground'
      | 'hmiTheme'
      | 'runtimeSimulation'
      | 'defaultScreenId'
    > & {
      loginScreenId?: string | null
    }
    screens: Screen[]
    widgetsByScreen: Record<string, DesignerWidget[]>
    languages: ProjectLanguage[]
    translations: WidgetTranslation[]
    /** Project glossary (absent in releases published before it). */
    glossary?: ProjectGlossaryTerm[]
    codeAssets: CodeAsset[]
    /** Screen and project event handlers (absent in releases published before them). */
    eventHandlers?: EventHandler[]
    /** Session variables: their value lives in each running client (absent in releases published before them). */
    sessionVariables?: Array<{ id: string; name: string; dataType: string }>
  }
}

/** Publishing queues a build: the release becomes active only when it is READY. */
export type PublishProjectResponse = Project & { release: ProjectRelease }

export interface ProjectRuntimePortConfig {
  runtimePort: number | null
  first: number | null
  last: number | null
}

export interface ProjectPayload {
  name: string
  code?: string
  description?: string
  status?: ProjectStatusType
  thumbnailUrl?: string
  screenWidth?: number
  screenHeight?: number
  screenTheme?: ProjectScreenTheme
  /** Empty clears it. */
  screenBackground?: string
  /** URL from uploadProjectFavicon; empty: the FinePro logo. */
  runtimeFaviconUrl?: string
  runtimeSimulation?: boolean
  /** Null: back to the built-in widget theme. */
  hmiTheme?: ProjectHmiTheme | null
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
  /** Lets a non-ADMIN member add other members. */
  canManageMembers: boolean
  createdAt: string
  user: ProjectMemberUser
}

export type ProjectMemberCandidate = ProjectMemberUser

export interface AddProjectMemberPayload {
  userId: string
  permission: ProjectPermission
  canManageMembers?: boolean
}

export interface UpdateProjectMemberPayload {
  permission?: ProjectPermission
  canManageMembers?: boolean
}
