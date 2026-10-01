import type { ComponentType } from 'react'
import { AlertOctagon, Bell, ClipboardList, Tag } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { AuditLogEntry } from '../../types'
import { auditLogStats } from '../../utils/audit-log.utils'

interface StatCardProps {
  label: string
  value: number
  hint: string
  icon: ComponentType<{ size?: number }>
  valueClassName: string
  iconClassName: string
}

function StatCard({ label, value, hint, icon: Icon, valueClassName, iconClassName }: StatCardProps) {
  return (
    <div className="bg-card border border-border rounded-xl p-4 flex items-center justify-between shadow-xs">
      <div>
        <div className="text-xs text-muted-foreground font-medium">{label}</div>
        <div className={`text-2xl font-bold mt-1 ${valueClassName}`}>{value}</div>
        <div className="text-[11px] text-muted-foreground mt-0.5">{hint}</div>
      </div>
      <div className={`p-3 rounded-lg border ${iconClassName}`}>
        <Icon size={20} />
      </div>
    </div>
  )
}

export function AuditLogStats({ logs }: { logs: readonly AuditLogEntry[] }) {
  const { t } = useTranslation()
  const stats = auditLogStats(logs)
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
      <StatCard
        label={t('auditLogs.stats.total')}
        value={stats.total}
        hint={t('auditLogs.stats.totalHint')}
        icon={ClipboardList}
        valueClassName="text-foreground"
        iconClassName="bg-blue-500/10 border-blue-500/20 text-blue-600 dark:text-blue-400"
      />
      <StatCard
        label={t('auditLogs.stats.tagOps')}
        value={stats.tagOps}
        hint={t('auditLogs.stats.tagOpsHint')}
        icon={Tag}
        valueClassName="text-amber-600 dark:text-amber-400"
        iconClassName="bg-amber-500/10 border-amber-500/20 text-amber-600 dark:text-amber-400"
      />
      <StatCard
        label={t('auditLogs.stats.alarms')}
        value={stats.alarms}
        hint={t('auditLogs.stats.alarmsHint')}
        icon={Bell}
        valueClassName="text-cyan-600 dark:text-cyan-400"
        iconClassName="bg-cyan-500/10 border-cyan-500/20 text-cyan-600 dark:text-cyan-400"
      />
      <StatCard
        label={t('auditLogs.stats.critical')}
        value={stats.criticals}
        hint={t('auditLogs.stats.criticalHint')}
        icon={AlertOctagon}
        valueClassName="text-rose-600 dark:text-rose-400"
        iconClassName="bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400"
      />
    </div>
  )
}
