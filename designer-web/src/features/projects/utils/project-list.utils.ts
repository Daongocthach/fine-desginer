import { paths } from '@/constants/routes'
import { ROLES } from '@/features/auth/constants'
import type { SortOrder } from '@/hooks/useSortState'
import type { User } from '@/types/user.types'
import type { Project } from '../types'

export type ProjectSortField = 'updatedAt' | 'name' | 'screens' | 'tags'
export type ProjectStatusFilter = 'ALL' | 'RUNNING' | 'STOPPED' | 'DRAFT'
export type ProjectTypeFilter = 'ALL' | 'SCADA' | 'WATER' | 'CONVEYOR' | 'PACKAGING' | 'POWER'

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
    const rawStatus = (project.status || '').toUpperCase()
    const isDraft = !project.publishedAt && !project.publishedVersion

    if (status === 'RUNNING' && rawStatus !== 'RUNNING') return false
    if (status === 'STOPPED' && rawStatus !== 'STOPPED') return false
    if (status === 'DRAFT' && !isDraft) return false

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
