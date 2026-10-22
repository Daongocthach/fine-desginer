import { useMemo, useState } from 'react'
import { usePagination } from '@/hooks/usePagination'
import { useSortState } from '@/hooks/useSortState'
import type { Project } from '../types'
import { filterAndSortProjects, type ProjectSortField, type ProjectStatusFilter } from '../utils/project-list.utils'

export type ProjectViewMode = 'table' | 'grid'

/** Search, status filter, sorting, view mode and pagination of the project list. */
export function useProjectList(projects: readonly Project[]) {
  const [search, setSearchState] = useState('')
  const [status, setStatusState] = useState<ProjectStatusFilter>('ALL')
  const [projectType, setProjectTypeState] = useState('ALL')
  const [viewMode, setViewMode] = useState<ProjectViewMode>('table')
  const { sort, setSort, toggleSort } = useSortState<ProjectSortField>('updatedAt', 'desc', 'desc')
  const visible = useMemo(
    () => filterAndSortProjects(projects, { search, status, projectType, field: sort.field, order: sort.order }),
    [projects, search, sort.field, sort.order, status, projectType],
  )
  const pagination = usePagination(visible)
  const { resetPage } = pagination

  return {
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
