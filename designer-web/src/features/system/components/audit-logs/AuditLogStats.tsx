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
    <div className="bg-card border border-border rounded-lg p-4 flex items-center justify-between">
      <div>
        <div className="text-xs text-muted-foreground font-medium">{label}</div>
        <div className={`font-mono text-2xl font-semibold tabular-nums mt-1 ${valueClassName}`}>{value}</div>
        <div className="text-2xs text-muted-foreground mt-0.5">{hint}</div>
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
        iconClassName="bg-primary/10 border-primary/20 text-primary"
      />
      <StatCard
        label={t('auditLogs.stats.tagOps')}
        value={stats.tagOps}
        hint={t('auditLogs.stats.tagOpsHint')}
        icon={Tag}
        valueClassName="text-warning"
        iconClassName="bg-warning/10 border-warning/20 text-warning"
      />
      <StatCard
        label={t('auditLogs.stats.alarms')}
        value={stats.alarms}
        hint={t('auditLogs.stats.alarmsHint')}
        icon={Bell}
        valueClassName="text-info"
        iconClassName="bg-info/10 border-info/20 text-info"
      />
      <StatCard
        label={t('auditLogs.stats.critical')}
        value={stats.criticals}
        hint={t('auditLogs.stats.criticalHint')}
        icon={AlertOctagon}
        valueClassName="text-destructive"
        iconClassName="bg-destructive/10 border-destructive/20 text-destructive"
      />
    </div>
  )
}
