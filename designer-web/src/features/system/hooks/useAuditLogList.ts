import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePagination } from '@/hooks/usePagination'
import type { AuditLogEntry } from '../types'
import {
  auditActionLabel,
  filterAuditLogs,
  type AuditCategoryFilter,
  type AuditSeverityFilter,
} from '../utils/audit-log.utils'

/** Search, filters and pagination of the audit log table. Changing a filter returns to the first page. */
export function useAuditLogList(logs: readonly AuditLogEntry[]) {
  const { t } = useTranslation()
  const [query, setQueryState] = useState('')
  const [category, setCategoryState] = useState<AuditCategoryFilter>('ALL')
  const [severity, setSeverityState] = useState<AuditSeverityFilter>('ALL')
  // The search also matches action labels in the current language.
  const filtered = useMemo(
    () => filterAuditLogs(logs, query, category, severity, (action) => auditActionLabel(t, action)),
    [category, logs, query, severity, t],
  )
  const pagination = usePagination(filtered, 10)
  const { resetPage } = pagination

  const withReset =
    <T>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value)
      resetPage()
    }

  return {
    query,
    category,
    severity,
    filtered,
    pagination,
    setQuery: withReset(setQueryState),
    setCategory: withReset(setCategoryState),
    setSeverity: withReset(setSeverityState),
    resetFilters: () => {
      setQueryState('')
      setCategoryState('ALL')
      setSeverityState('ALL')
      resetPage()
    },
  }
}
