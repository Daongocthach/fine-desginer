import { paths } from '@/constants/routes'
import { ROLES } from '@/features/auth/constants'
import type { SortOrder } from '@/hooks/useSortState'
import type { User } from '@/types/user.types'
import type { Project } from '../types'

export type ProjectSortField = 'updatedAt' | 'name' | 'status' | 'description' | 'screens' | 'tags'
export type ProjectStatusFilter = 'ALL' | 'RUNNING' | 'STOPPED' | 'DRAFT'
export type ProjectTypeFilter = 'ALL' | 'SCADA' | 'WATER' | 'CONVEYOR' | 'PACKAGING' | 'POWER'

/** Opens the default screen in the designer, or the project page that picks/creates one. */
export function projectEntryPath(project: Pick<Project, 'id' | 'defaultScreenId'>) {
  return project.defaultScreenId ? paths.designer(project.defaultScreenId) : paths.project(project.id)
}

/**
 * Project ADMIN access as the server computes it (`accessPermission`): system
 * ADMINs, and members with ADMIN permission on an account that is not read-only.
 */
export function canManageProject(user: User | null | undefined, project: Project) {
  return Boolean(user) && project.accessPermission === 'ADMIN'
}

/** Project managers, plus members granted the right to add other members (server `canManageMembers`). */
export function canAddProjectMembers(user: User | null | undefined, project: Project) {
  return canManageProject(user, project) || Boolean(user && project.canManageMembers)
}

export function isOperator(user: User | null | undefined) {
  return user?.role === ROLES.operator
}

function isDraftProject(project: Project) {
  return !project.publishedAt && !project.publishedVersion
}

function matchesStatus(project: Project, status: ProjectStatusFilter) {
  const rawStatus = (project.status || '').toUpperCase()
  if (status === 'RUNNING') return rawStatus === 'RUNNING'
  if (status === 'STOPPED') return rawStatus === 'STOPPED'
  if (status === 'DRAFT') return isDraftProject(project)
  return true
}

/** Status rank used for sorting: running, stopped, then draft. */
function statusRank(project: Project) {
  if ((project.status || '').toUpperCase() === 'RUNNING') return 0
  return isDraftProject(project) ? 2 : 1
}

export function filterAndSortProjects(
  projects: readonly Project[],
  {
    search,
    status,
    projectType = 'ALL',
    field,
    order,
  }: {
    search: string
    status: ProjectStatusFilter
    projectType?: string
    field: ProjectSortField
    order: SortOrder
  },
): Project[] {
  const query = search.trim().toLowerCase()
  const result = projects.filter((project) => {
    if (!matchesStatus(project, status)) return false

    if (projectType && projectType !== 'ALL') {
      const typeKey = projectType.toLowerCase()
      const text = `${project.name} ${project.code ?? ''} ${project.description ?? ''}`.toLowerCase()
      if (
        typeKey === 'scada' &&
        !text.includes('scada') &&
        !text.includes('hmi') &&
        !text.includes('scania') &&
        !text.includes('mixer')
      ) {
        return false
      }
      if (
        typeKey === 'water' &&
        !text.includes('water') &&
        !text.includes('tank') &&
        !text.includes('nước') &&
        !text.includes('bồn')
      ) {
        return false
      }
      if (
        typeKey === 'conveyor' &&
        !text.includes('conveyor') &&
        !text.includes('băng tải') &&
        !text.includes('rót') &&
        !text.includes('tray')
      ) {
        return false
      }
      if (
        typeKey === 'packaging' &&
        !text.includes('pack') &&
        !text.includes('khay') &&
        !text.includes('tray') &&
        !text.includes('đóng gói')
      ) {
        return false
      }
      if (
        typeKey === 'power' &&
        !text.includes('power') &&
        !text.includes('điện') &&
        !text.includes('năng lượng') &&
        !text.includes('energy')
      ) {
        return false
      }
    }

    if (!query) return true
    return (
      project.name.toLowerCase().includes(query) ||
      Boolean(project.code?.toLowerCase().includes(query)) ||
      Boolean(project.description?.toLowerCase().includes(query)) ||
      Boolean(project.owner?.displayName?.toLowerCase().includes(query)) ||
      Boolean(project.owner?.username?.toLowerCase().includes(query))
    )
  })

  const compare = (a: Project, b: Project) => {
    switch (field) {
      case 'name':
        return a.name.localeCompare(b.name)
      case 'status':
        return statusRank(a) - statusRank(b)
      case 'description':
        return (a.description ?? '').localeCompare(b.description ?? '')
      case 'screens':
        return (a._count?.screens ?? 0) - (b._count?.screens ?? 0)
      case 'tags':
        return a.tagsCount - b.tagsCount
      default:
        return new Date(a.updatedAt || a.createdAt).getTime() - new Date(b.updatedAt || b.createdAt).getTime()
    }
  }
  return result.sort((a, b) => (order === 'asc' ? compare(a, b) : -compare(a, b)))
}
