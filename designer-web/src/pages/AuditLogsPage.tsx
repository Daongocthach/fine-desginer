import { LoadingState } from '@/common/components/feedback'
import { useState } from 'react'
import { useInfiniteQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { RefreshCw } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { listAuditLogs } from '@/features/monitoring/services/monitoring.service'
import type { AuditLogEntry } from '@/features/monitoring/types/monitoring.types'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { getErrorMessage } from '@/services/api'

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
      <div className="space-y-4">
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
          <LoadingState message={t('auditLogs.loading')} />
        ) : query.error ? (
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(query.error, t('auditLogs.loadError'))}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">{t('auditLogs.table.time')}</th>
                  <th className="px-3 py-2 font-medium">{t('auditLogs.table.actor')}</th>
                  <th className="px-3 py-2 font-medium">{t('auditLogs.table.action')}</th>
                  <th className="px-3 py-2 font-medium">{t('auditLogs.table.target')}</th>
                  <th className="px-3 py-2 font-medium">{t('auditLogs.table.detail')}</th>
                  <th className="px-3 py-2 font-medium">{t('auditLogs.table.ip')}</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                      {t('auditLogs.empty.title')}
                    </td>
                  </tr>
                )}
                {items.map((entry) => (
                  <tr key={entry.id} className="border-t border-border align-top">
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                    <td className="px-3 py-2">{entry.actor ?? entry.userId ?? '—'}</td>
                    <td className="px-3 py-2">
                      <Badge variant={entry.action === 'auth.login_failed' ? 'destructive' : 'secondary'}>
                        {t(actionKey(entry.action), entry.action)}
                      </Badge>
                    </td>
                    <td className="max-w-48 truncate px-3 py-2 font-mono text-xs" title={entry.target ?? ''}>
                      {entry.target ?? ''}
                    </td>
                    <td className="max-w-md break-all px-3 py-2 font-mono text-xs text-muted-foreground">
                      {detailText(entry)}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">{entry.ip ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {query.hasNextPage && (
          <Button
            type="button"
            variant="outline"
            onClick={() => void query.fetchNextPage()}
            disabled={query.isFetchingNextPage}
          >
            {t('auditLogs.more')}
          </Button>
        )}
      </div>
    </DashboardLayout>
  )
}
