import { RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { SearchField } from '@/common/components/SearchField'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import {
  AUDIT_CATEGORY_FILTERS,
  AUDIT_SEVERITY_FILTERS,
  type AuditCategoryFilter,
  type AuditSeverityFilter,
} from '../../utils/audit-log.utils'

interface AuditLogFiltersProps {
  query: string
  category: AuditCategoryFilter
  severity: AuditSeverityFilter
  onQueryChange: (query: string) => void
  onCategoryChange: (category: AuditCategoryFilter) => void
  onSeverityChange: (severity: AuditSeverityFilter) => void
  onReset: () => void
}

export function AuditLogFilters({
  query,
  category,
  severity,
  onQueryChange,
  onCategoryChange,
  onSeverityChange,
  onReset,
}: AuditLogFiltersProps) {
  const { t } = useTranslation()
  const filtered = Boolean(query) || category !== 'ALL' || severity !== 'ALL'

  return (
    <div className="bg-card border border-border rounded-lg p-4 space-y-3">
      <div className="flex flex-col md:flex-row gap-3 md:items-end justify-between">
        <SearchField
          value={query}
          onChange={onQueryChange}
          placeholder={t('auditLogs.searchPlaceholder')}
          className="w-full md:max-w-md max-w-none"
        />
        <div className="flex flex-wrap items-end gap-2.5 w-full md:w-auto justify-start md:justify-end">
          <div className="w-[200px]">
            <Select value={category} onValueChange={(value) => onCategoryChange(value as AuditCategoryFilter)}>
              <SelectTrigger label={t('auditLogs.columns.category')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AUDIT_CATEGORY_FILTERS.map((item) => (
                  <SelectItem key={item} value={item}>
                    {t(`auditLogs.categories.${item}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="w-[170px]">
            <Select value={severity} onValueChange={(value) => onSeverityChange(value as AuditSeverityFilter)}>
              <SelectTrigger label={t('auditLogs.columns.severity')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AUDIT_SEVERITY_FILTERS.map((item) => (
                  <SelectItem key={item} value={item}>
                    {t(`auditLogs.severities.${item}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {filtered && (
            <Button type="button" variant="secondary" onClick={onReset}>
              <RotateCcw size={16} aria-hidden="true" />
              {t('auditLogs.resetFilters')}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
