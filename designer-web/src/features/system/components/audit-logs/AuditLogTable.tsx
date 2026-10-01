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
        <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:bg-[#080f1c] dark:text-slate-400 dark:border-slate-800">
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
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
          {entries.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-6 py-12 text-center text-slate-500 dark:text-slate-400">
                <div className="max-w-sm mx-auto flex flex-col items-center">
                  <div className="p-3 rounded-full bg-slate-100 text-slate-400 mb-3 dark:bg-slate-800/60">
                    <ClipboardList size={28} />
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{t('auditLogs.empty.title')}</p>
                  <p className="text-xs text-slate-500 mt-1">{t('auditLogs.empty.desc')}</p>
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
              <tr
                key={entry.id}
                className="hover:bg-slate-50 transition-colors text-slate-700 dark:hover:bg-slate-800/30 dark:text-slate-300"
              >
                <td className="px-4 py-3.5 whitespace-nowrap">
                  <div className="flex flex-col">
                    <span className="font-mono text-xs text-slate-800 dark:text-slate-200">{entry.timestamp}</span>
                    <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                      <span className="font-mono text-slate-400 dark:text-slate-500">{entry.id}</span>
                      <span aria-hidden="true">•</span>
                      <span>{formatRelativeTime(entry.timestamp, i18n.language)}</span>
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <div
                      aria-hidden="true"
                      className="w-7 h-7 rounded-full bg-blue-600 border border-blue-700/50 dark:border-blue-500/50 text-white text-xs font-bold flex items-center justify-center shrink-0 shadow-sm"
                    >
                      {entry.user.avatarInitials}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate max-w-[140px]">
                        {entry.user.displayName}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate max-w-[140px]">
                        {getRoleLabel(t, entry.user.role)} • {entry.ipAddress}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  <div className="flex flex-col items-start gap-1">
                    <AuditCategoryBadge category={entry.category} />
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                      {auditActionLabel(t, entry.action)}
                    </span>
                  </div>
                </td>
                <td className="px-4 py-3.5">
                  <span
                    className="font-mono text-xs text-blue-700 bg-blue-50 px-2 py-1 rounded-md border border-blue-200 inline-block max-w-[200px] truncate dark:text-blue-300 dark:bg-blue-950/40 dark:border-blue-800/40"
                    title={entry.targetResource}
                  >
                    {entry.targetResource}
                  </span>
                </td>
                <td className="px-4 py-3.5 max-w-[280px]">
                  <p className="text-xs text-slate-700 dark:text-slate-300 truncate" title={entry.details.description}>
                    {entry.details.description}
                  </p>
                  {entry.details.oldValue !== undefined && entry.details.newValue !== undefined && (
                    <div className="flex items-center gap-1.5 mt-1 font-mono text-[11px]">
                      <span className="text-rose-600 line-through bg-rose-50 border border-rose-200 px-1.5 py-0.5 rounded dark:text-rose-400 dark:bg-rose-950/40 dark:border-transparent">
                        {String(entry.details.oldValue)}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">
                        →
                      </span>
                      <span className="text-emerald-700 font-semibold bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded dark:text-emerald-400 dark:bg-emerald-950/40 dark:border-transparent">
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
