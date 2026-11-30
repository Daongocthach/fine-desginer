import { ClipboardList, Eye, FilterX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Avatar, AvatarFallback } from '@/common/components/ui/avatar'
import { Button } from '@/common/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { formatRelativeTime } from '@/utils/date.utils'
import { getRoleLabel } from '@/utils/role-label'
import type { AuditLogEntry } from '../../types'
import { auditActionLabel } from '../../utils/audit-log.utils'
import { AuditCategoryBadge, AuditSeverityBadge } from './AuditBadges'

const HEAD_CLASS = 'h-auto px-4 py-3.5 font-bold'
const CELL_CLASS = 'px-4 py-3.5 text-sm text-foreground/80'

interface AuditLogTableProps {
  entries: readonly AuditLogEntry[]
  onInspect: (entry: AuditLogEntry) => void
  onClearFilters: () => void
}

export function AuditLogTable({ entries, onInspect, onClearFilters }: AuditLogTableProps) {
  const { t, i18n } = useTranslation()
  return (
    <Table className="text-left">
      <TableHeader className="bg-muted/50">
        <TableRow className="hover:bg-transparent">
          <TableHead className={HEAD_CLASS}>{t('auditLogs.columns.timeEvent')}</TableHead>
          <TableHead className={HEAD_CLASS}>{t('auditLogs.columns.operator')}</TableHead>
          <TableHead className={HEAD_CLASS}>{t('auditLogs.columns.category')}</TableHead>
          <TableHead className={HEAD_CLASS}>{t('auditLogs.columns.targetResource')}</TableHead>
          <TableHead className={HEAD_CLASS}>{t('auditLogs.columns.changeDetail')}</TableHead>
          <TableHead className={HEAD_CLASS}>{t('auditLogs.columns.severity')}</TableHead>
          <TableHead className={cn(HEAD_CLASS, 'text-right')}>{t('auditLogs.columns.detail')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {entries.length === 0 ? (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={7} className="px-6 py-12 text-center text-sm text-muted-foreground">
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
                  <FilterX size={16} aria-hidden="true" />
                  {t('auditLogs.empty.clearFilters')}
                </Button>
              </div>
            </TableCell>
          </TableRow>
        ) : (
          entries.map((entry) => (
            <TableRow key={entry.id}>
              <TableCell className={cn(CELL_CLASS, 'whitespace-nowrap')}>
                <div className="flex flex-col">
                  <span className="font-mono text-xs text-foreground">{entry.timestamp}</span>
                  <span className="text-2xs text-muted-foreground flex items-center gap-1 mt-0.5">
                    <span className="font-mono text-muted-foreground">{entry.id}</span>
                    <span aria-hidden="true">•</span>
                    <span>{formatRelativeTime(entry.timestamp, i18n.language)}</span>
                  </span>
                </div>
              </TableCell>
              <TableCell className={CELL_CLASS}>
                <div className="flex items-center gap-2.5">
                  <Avatar aria-hidden="true" className="h-7 w-7 border border-primary/50 shadow-sm">
                    <AvatarFallback className="bg-primary text-xs font-bold text-primary-foreground">
                      {entry.user.avatarInitials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-foreground truncate max-w-[140px]">
                      {entry.user.displayName}
                    </div>
                    <div className="text-2xs text-muted-foreground truncate max-w-[140px]">
                      {getRoleLabel(t, entry.user.role)} • {entry.ipAddress}
                    </div>
                  </div>
                </div>
              </TableCell>
              <TableCell className={CELL_CLASS}>
                <div className="flex flex-col items-start gap-1">
                  <AuditCategoryBadge category={entry.category} />
                  <span className="text-xs font-medium text-foreground mt-0.5">
                    {auditActionLabel(t, entry.action)}
                  </span>
                </div>
              </TableCell>
              <TableCell className={CELL_CLASS}>
                <SimpleTooltip content={entry.targetResource}>
                  <span className="font-mono text-xs text-primary bg-primary/10 px-2 py-1 rounded-md border border-primary/25 inline-block max-w-[200px] truncate">
                    {entry.targetResource}
                  </span>
                </SimpleTooltip>
              </TableCell>
              <TableCell className={cn(CELL_CLASS, 'max-w-[280px]')}>
                <SimpleTooltip content={entry.details.description}>
                  <p className="text-xs text-foreground/80 truncate">{entry.details.description}</p>
                </SimpleTooltip>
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
              </TableCell>
              <TableCell className={cn(CELL_CLASS, 'whitespace-nowrap')}>
                <AuditSeverityBadge severity={entry.severity} />
              </TableCell>
              <TableCell className={cn(CELL_CLASS, 'text-right whitespace-nowrap')}>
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
              </TableCell>
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  )
}
