import { useState } from 'react'
import { Download, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import { AuditLogDetailDialog } from '@/features/system/components/audit-logs/AuditLogDetailDialog'
import { AuditLogFilters } from '@/features/system/components/audit-logs/AuditLogFilters'
import { AuditLogPagination } from '@/features/system/components/audit-logs/AuditLogPagination'
import { AuditLogStats } from '@/features/system/components/audit-logs/AuditLogStats'
import { AuditLogTable } from '@/features/system/components/audit-logs/AuditLogTable'
import { useAuditLogList } from '@/features/system/hooks/useAuditLogList'
import { MOCK_AUDIT_LOGS } from '@/features/system/mocks/audit-log.mock'
import type { AuditLogEntry } from '@/features/system/types'
import { auditLogsToCsv, downloadTextFile } from '@/features/system/utils/audit-log.utils'
import { DashboardLayout } from '@/layouts/DashboardLayout'

/**
 * Audit trail UI backed by sample data. It is not routed yet: `/audit-logs`
 * shows the placeholder page until the server exposes audit records.
 */
export default function AuditLogsPage() {
  const { t } = useTranslation()
  const [logs, setLogs] = useState<AuditLogEntry[]>(MOCK_AUDIT_LOGS)
  const [selectedEntry, setSelectedEntry] = useState<AuditLogEntry | null>(null)
  const list = useAuditLogList(logs)
  const fileDate = new Date().toISOString().slice(0, 10)

  const exportCsv = () => {
    downloadTextFile(auditLogsToCsv(list.filtered, t), `audit_logs_${fileDate}.csv`, 'text/csv')
    toast.success(t('auditLogs.exported', { count: list.filtered.length, format: 'CSV' }))
  }

  const exportJson = () => {
    downloadTextFile(JSON.stringify(list.filtered, null, 2), `audit_logs_${fileDate}.json`, 'application/json')
    toast.success(t('auditLogs.exported', { count: list.filtered.length, format: 'JSON' }))
  }

  return (
    <DashboardLayout
      title={t('auditLogs.title')}
      breadcrumb={t('auditLogs.breadcrumb')}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={exportCsv}>
            <Download size={14} />
            <span>{t('auditLogs.exportCsv')}</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={exportJson}>
            <Download size={14} />
            <span>{t('auditLogs.exportJson')}</span>
          </Button>
          <Button type="button" size="sm" onClick={() => setLogs([...MOCK_AUDIT_LOGS])}>
            <RotateCcw size={14} />
            <span>{t('common.refresh')}</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <AuditLogStats logs={logs} />
        <AuditLogFilters
          query={list.query}
          category={list.category}
          severity={list.severity}
          onQueryChange={list.setQuery}
          onCategoryChange={list.setCategory}
          onSeverityChange={list.setSeverity}
          onReset={list.resetFilters}
        />
        <div className="bg-white border border-slate-200 dark:bg-[#0d1627] dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          <AuditLogTable
            entries={list.pagination.pageItems}
            onInspect={setSelectedEntry}
            onClearFilters={list.resetFilters}
          />
          <AuditLogPagination pagination={list.pagination} />
        </div>
      </div>

      <AuditLogDetailDialog entry={selectedEntry} onClose={() => setSelectedEntry(null)} />
    </DashboardLayout>
  )
}
