import { ClipboardList, Eye } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { formatRelativeTime } from '@/utils/date.utils'
import { getRoleLabel } from '@/utils/role-label'
import type { AuditLogEntry } from '../../types'
import { auditActionLabel } from '../../utils/audit-log.utils'
import { AuditCategoryBadge, AuditSeverityBadge } from './AuditBadges'

interface AuditLogTableProps {
  entries: readonly AuditLogEntry[]
  onInspect: (entry: AuditLogEntry) => void
  onClearFilters: () => void
}

export function AuditLogTable({ entries, onInspect, onClearFilters }: AuditLogTableProps) {
  const { t, i18n } = useTranslation()
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-muted/50 text-2xs font-bold uppercase tracking-wider text-muted-foreground border-b border-border">
          <tr>
            <th className="px-4 py-3.5">{t('auditLogs.columns.timeEvent')}</th>
            <th className="px-4 py-3.5">{t('auditLogs.columns.operator')}</th>
            <th className="px-4 py-3.5">{t('auditLogs.columns.category')}</th>
            <th className="px-4 py-3.5">{t('auditLogs.columns.targetResource')}</th>
            <th className="px-4 py-3.5">{t('auditLogs.columns.changeDetail')}</th>
            <th className="px-4 py-3.5">{t('auditLogs.columns.severity')}</th>
            <th className="px-4 py-3.5 text-right">{t('auditLogs.columns.detail')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {entries.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-6 py-12 text-center text-muted-foreground">
                <div className="max-w-sm mx-auto flex flex-col items-center">
                  <div className="p-3 rounded-full bg-muted text-muted-foreground mb-3">
                    <ClipboardList size={28} />
                  </div>
                  <p className="text-sm font-semibold text-foreground">{t('auditLogs.empty.title')}</p>
                  <p className="text-xs text-muted-foreground mt-1">{t('auditLogs.empty.desc')}</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onClearFilters}
                    className="mt-3 text-primary"
                  >
                    {t('auditLogs.empty.clearFilters')}
                  </Button>
                </div>
              </td>
            </tr>
          ) : (
            entries.map((entry) => (
              <tr key={entry.id} className="hover:bg-muted/50 transition-colors text-foreground/80">
                <td className="px-4 py-3.5 whitespace-nowrap">
                  <div className="flex flex-col">
                    <span className="font-mono text-xs text-foreground">{entry.timestamp}</span>
                    <span className="text-2xs text-muted-foreground flex items-center gap-1 mt-0.5">
                      <span className="font-mono text-muted-foreground">{entry.id}</span>
                      <span aria-hidden="true">•</span>
                      <span>{formatRelativeTime(entry.timestamp, i18n.language)}</span>
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <div
                      aria-hidden="true"
                      className="w-7 h-7 rounded-full bg-primary border border-primary/50 text-primary-foreground text-xs font-bold flex items-center justify-center shrink-0 shadow-sm"
                    >
                      {entry.user.avatarInitials}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-foreground truncate max-w-[140px]">
                        {entry.user.displayName}
                      </div>
                      <div className="text-2xs text-muted-foreground truncate max-w-[140px]">
                        {getRoleLabel(t, entry.user.role)} • {entry.ipAddress}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-col items-start gap-1">
                    <AuditCategoryBadge category={entry.category} />
                    <span className="text-xs font-medium text-foreground mt-0.5">
                      {auditActionLabel(t, entry.action)}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  <span
                    className="font-mono text-xs text-primary bg-primary/10 px-2 py-1 rounded-md border border-primary/25 inline-block max-w-[200px] truncate"
                    title={entry.targetResource}
                  >
                    {entry.targetResource}
                  </span>
                </td>
                <td className="px-4 py-3.5 max-w-[280px]">
                  <p className="text-xs text-foreground/80 truncate" title={entry.details.description}>
                    {entry.details.description}
                  </p>
                  {entry.details.oldValue !== undefined && entry.details.newValue !== undefined && (
                    <div className="flex items-center gap-1.5 mt-1 font-mono text-2xs">
                      <span className="text-destructive line-through bg-destructive/10 border border-destructive/25 px-1.5 py-0.5 rounded dark:border-transparent">
                        {String(entry.details.oldValue)}
                      </span>
                      <span className="text-muted-foreground" aria-hidden="true">
                        →
                      </span>
                      <span className="text-success font-semibold bg-success/10 border border-success/25 px-1.5 py-0.5 rounded dark:border-transparent">
                        {String(entry.details.newValue)}
                      </span>
                    </div>
                  )}
                </td>
                <td className="px-4 py-3.5 whitespace-nowrap">
                  <AuditSeverityBadge severity={entry.severity} />
                </td>
                <td className="px-4 py-3.5 text-right whitespace-nowrap">
                  <Button
                    variant="outline"
                    size="xs"
                    type="button"
                    onClick={() => onInspect(entry)}
                    aria-label={`${t('auditLogs.viewDetail')} ${entry.id}`}
                    className="gap-1.5"
                  >
                    <Eye size={13} />
                    <span className="hidden sm:inline">{t('auditLogs.columns.detail')}</span>
                  </Button>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
