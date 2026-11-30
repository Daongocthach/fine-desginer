import { LoadingState } from '@/common/components/feedback'
import { useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ChevronDown, RefreshCw } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { listAuditLogs } from '@/features/monitoring/services/monitoring.service'
import type { AuditLogEntry } from '@/features/monitoring/types/monitoring.types'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'

const FILTERS = [
  ['all', ''],
  ['tagWrite', 'tag.write'],
  ['auth', 'auth.'],
  ['release', 'release.'],
  ['projectStatus', 'project.status'],
  ['alarmAck', 'alarm.ack'],
  ['tagMonitoring', 'tag.monitoring'],
] as const
const ALL = '__all__'
const HEAD_CLASS = 'h-auto px-3 py-2 text-xs font-medium normal-case tracking-normal'
const CELL_CLASS = 'px-3 py-2 align-top text-sm'

/** Translation key of an action (`tag.write` → `tag_write`). */
const actionKey = (action: string) => `auditLogs.actionNames.${action.replace(/\./g, '_')}`

function detailText(entry: AuditLogEntry): string {
  const detail = entry.detail ?? {}
  if (entry.action === 'tag.write')
    return `${String(detail.address ?? '')} = ${JSON.stringify(detail.value)} (${String(detail.status ?? '')}, ${String(detail.consumer ?? '')})`
  const text = JSON.stringify(detail)
  return text === '{}' ? '' : text
}

/** Audit trail: tag writes, sign-ins, publishing, start/stop, alarm acknowledgements (administrators). */
export default function AuditLogsPage() {
  const { t } = useTranslation()
  const [action, setAction] = useState<string>('')
  const query = useInfiniteQuery({
    queryKey: ['audit-logs', action],
    queryFn: ({ pageParam, signal }) =>
      listAuditLogs({ action: action || undefined, before: pageParam || undefined, limit: 100 }, signal),
    initialPageParam: '',
    getNextPageParam: (page) => page.nextBefore ?? undefined,
  })
  const items = query.data?.pages.flatMap((page) => page.items) ?? []

  return (
    <DashboardLayout
      title={t('auditLogs.title')}
      breadcrumb={t('auditLogs.breadcrumb')}
      action={
        <Button type="button" size="sm" onClick={() => void query.refetch()} disabled={query.isFetching}>
          <RefreshCw size={14} className={query.isFetching ? 'animate-spin' : ''} />
          <span>{t('auditLogs.refresh')}</span>
        </Button>
      }
    >
      <div className="flex-1 min-h-0 flex flex-col gap-4">
        <div className="max-w-xs">
          <Select value={action || ALL} onValueChange={(value) => setAction(value === ALL ? '' : value)}>
            <SelectTrigger label={t('auditLogs.filter')} className="h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FILTERS.map(([key, value]) => (
                <SelectItem key={key} value={value || ALL}>
                  {t(`auditLogs.filters.${key}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {query.isLoading ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border bg-card p-6">
            <LoadingState message={t('auditLogs.loading')} />
          </div>
        ) : query.error ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border bg-card p-6">
            <p role="alert" className="text-sm text-destructive">
              {getErrorMessage(query.error, t('auditLogs.loadError'))}
            </p>
          </div>
        ) : (
          <Table className="text-left">
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent">
                <TableHead className={HEAD_CLASS}>{t('auditLogs.table.time')}</TableHead>
                <TableHead className={HEAD_CLASS}>{t('auditLogs.table.actor')}</TableHead>
                <TableHead className={HEAD_CLASS}>{t('auditLogs.table.action')}</TableHead>
                <TableHead className={HEAD_CLASS}>{t('auditLogs.table.target')}</TableHead>
                <TableHead className={HEAD_CLASS}>{t('auditLogs.table.detail')}</TableHead>
                <TableHead className={HEAD_CLASS}>{t('auditLogs.table.ip')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={6} className="px-3 py-8 text-center text-sm text-muted-foreground">
                    {t('auditLogs.empty.title')}
                  </TableCell>
                </TableRow>
              )}
              {items.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className={cn(CELL_CLASS, 'whitespace-nowrap font-mono text-xs')}>
                    {new Date(entry.createdAt).toLocaleString()}
                  </TableCell>
                  <TableCell className={CELL_CLASS}>{entry.actor ?? entry.userId ?? '—'}</TableCell>
                  <TableCell className={CELL_CLASS}>
                    <Badge variant={entry.action === 'auth.login_failed' ? 'destructive' : 'secondary'}>
                      {t(actionKey(entry.action), entry.action)}
                    </Badge>
                  </TableCell>
                  <TableCell className={cn(CELL_CLASS, 'max-w-48 font-mono text-xs')}>
                    <SimpleTooltip content={entry.target}>
                      <span className="block truncate">{entry.target ?? ''}</span>
                    </SimpleTooltip>
                  </TableCell>
                  <TableCell className={cn(CELL_CLASS, 'max-w-md break-all font-mono text-xs text-muted-foreground')}>
                    {detailText(entry)}
                  </TableCell>
                  <TableCell className={cn(CELL_CLASS, 'font-mono text-xs')}>{entry.ip ?? ''}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {query.hasNextPage && (
          <Button
            type="button"
            variant="outline"
            onClick={() => void query.fetchNextPage()}
            disabled={query.isFetchingNextPage}
          >
            <ChevronDown size={14} aria-hidden="true" />
            {t('auditLogs.more')}
          </Button>
        )}
      </div>
    </DashboardLayout>
  )
}
