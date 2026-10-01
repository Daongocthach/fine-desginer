import { useMemo, useState } from 'react'
import { usePagination } from '@/hooks/usePagination'
import { useSortState } from '@/hooks/useSortState'
import type { Datasource } from '../types'
import { filterAndSortConnections, type ConnectionSortField } from '../utils/connection.utils'

/** Search, sort and pagination state of the connection table. */
export function useConnectionList(datasources: readonly Datasource[]) {
  const [search, setSearchState] = useState('')
  const { sort, toggleSort } = useSortState<ConnectionSortField>('name', 'asc', 'asc')
  const visible = useMemo(
    () => filterAndSortConnections(datasources, search, sort.field, sort.order),
    [datasources, search, sort.field, sort.order],
  )
  const pagination = usePagination(visible)
  const { resetPage } = pagination

  const setSearch = (value: string) => {
    setSearchState(value)
    resetPage()
  }

  return { search, setSearch, sort, toggleSort, visible, pagination }
}
