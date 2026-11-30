import { useMemo, useState } from 'react'
import { usePagination } from '@/hooks/usePagination'
import { useSortState } from '@/hooks/useSortState'
import type { Project } from '../types'
import { filterAndSortProjects, type ProjectSortField, type ProjectStatusFilter } from '../utils/project-list.utils'

export type ProjectViewMode = 'table' | 'grid'
/** Main list (`active`) or the Archive tab. */
export type ProjectListScope = 'active' | 'archived'

/** Active/archived scope, search, status filter, sorting, view mode and pagination of the project list. */
export function useProjectList(projects: readonly Project[]) {
  const [scope, setScopeState] = useState<ProjectListScope>('active')
  const [search, setSearchState] = useState('')
  const [status, setStatusState] = useState<ProjectStatusFilter>('ALL')
  const [projectType, setProjectTypeState] = useState('ALL')
  const [viewMode, setViewMode] = useState<ProjectViewMode>('table')
  const { sort, setSort, toggleSort } = useSortState<ProjectSortField>('updatedAt', 'desc', 'desc')
  const { activeProjects, archivedProjects } = useMemo(
    () => ({
      activeProjects: projects.filter((project) => !project.archivedAt),
      archivedProjects: projects.filter((project) => Boolean(project.archivedAt)),
    }),
    [projects],
  )
  const scoped = scope === 'archived' ? archivedProjects : activeProjects
  const visible = useMemo(
    () => filterAndSortProjects(scoped, { search, status, projectType, field: sort.field, order: sort.order }),
    [scoped, search, sort.field, sort.order, status, projectType],
  )
  const pagination = usePagination(visible)
  const { resetPage } = pagination

  return {
    scope,
    activeCount: activeProjects.length,
    archivedCount: archivedProjects.length,
    search,
    status,
    projectType,
    sort,
    viewMode,
    visible,
    pagination,
    setViewMode,
    setSort,
    toggleSort,
    setScope: (value: ProjectListScope) => {
      setScopeState(value)
      resetPage()
    },
    setSearch: (value: string) => {
      setSearchState(value)
      resetPage()
    },
    setStatus: (value: ProjectStatusFilter) => {
      setStatusState(value)
      resetPage()
    },
    setProjectType: (value: string) => {
      setProjectTypeState(value)
      resetPage()
    },
  }
}
