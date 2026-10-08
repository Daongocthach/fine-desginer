import { paths } from '@/constants/routes'
import { ROLES } from '@/features/auth/constants'
import type { SortOrder } from '@/hooks/useSortState'
import type { User } from '@/types/user.types'
import type { Project } from '../types'

export type ProjectSortField = 'updatedAt' | 'name' | 'screens' | 'tags'
export type ProjectStatusFilter = 'ALL' | 'RUNNING' | 'STOPPED'

/** Opens the default screen in the designer, or the project page that picks/creates one. */
export function projectEntryPath(project: Pick<Project, 'id' | 'defaultScreenId'>) {
  return project.defaultScreenId ? paths.designer(project.defaultScreenId) : paths.project(project.id)
}

/** ADMIN manages every project; an ENGINEER manages projects they own or administer. */
export function canManageProject(user: User | null | undefined, project: Project) {
  if (!user) return false
  if (user.role === ROLES.admin) return true
  return user.role === ROLES.engineer && (project.ownerId === user.id || project.accessPermission === 'ADMIN')
}

/** Project managers, plus members granted the right to add other members. */
export function canAddProjectMembers(user: User | null | undefined, project: Project) {
  if (canManageProject(user, project)) return true
  return Boolean(user && user.role !== ROLES.operator && project.canManageMembers)
}

export function isOperator(user: User | null | undefined) {
  return user?.role === ROLES.operator
}

export function filterAndSortProjects(
  projects: readonly Project[],
  {
    search,
    status,
    field,
    order,
  }: { search: string; status: ProjectStatusFilter; field: ProjectSortField; order: SortOrder },
): Project[] {
  const query = search.trim().toLowerCase()
  const result = projects.filter((project) => {
    if (status !== 'ALL' && (project.status || '').toUpperCase() !== status) return false
    if (!query) return true
    return (
      project.name.toLowerCase().includes(query) ||
      Boolean(project.code?.toLowerCase().includes(query)) ||
      Boolean(project.description?.toLowerCase().includes(query)) ||
      Boolean(project.owner?.displayName?.toLowerCase().includes(query))
    )
  })

  const compare = (a: Project, b: Project) => {
    switch (field) {
      case 'name':
        return a.name.localeCompare(b.name)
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
