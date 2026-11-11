import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Activity } from 'lucide-react'
import { Badge, type BadgeProps } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { Dialog, DialogBar, DialogContent } from '@/common/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { getErrorMessage } from '@/services/api'
import { useDatasourceDiagnostics } from '../hooks/useDatasourceDiagnostics'
import type { DatasourceDiagnostics } from '../types'
import { diagnosticsHealth, type DiagnosticsHealth } from '../utils/diagnostics.utils'

const HEALTH_BADGE: Record<DiagnosticsHealth, BadgeProps['variant']> = {
  ok: 'active',
  error: 'destructive',
  idle: 'offline',
  off: 'archived',
}

function time(value: string | undefined): string {
  return value ? new Date(value).toLocaleTimeString() : '—'
}

function connectionText(t: TFunction, row: DatasourceDiagnostics): string {
  const { connection } = row
  if (!connection) return '—'
  const parts = [connection.connected ? t('connections.diagnostics.open') : t('connections.diagnostics.closed')]
  if (connection.queued) parts.push(t('connections.diagnostics.queued', { count: connection.queued }))
  if (connection.failures) parts.push(t('connections.diagnostics.failures', { count: connection.failures }))
  return parts.join(' · ')
}

function DiagnosticsTable({ rows }: { rows: DatasourceDiagnostics[] }) {
  const { t } = useTranslation()
  return (
    <Table className="text-xs">
        <TableHeader className="bg-primary/10">
          <TableRow>
            <TableHead>{t('connections.diagnostics.columns.name')}</TableHead>
            <TableHead>{t('connections.diagnostics.columns.state')}</TableHead>
            <TableHead className="text-right">{t('connections.diagnostics.columns.watched')}</TableHead>
            <TableHead className="text-right">{t('connections.diagnostics.columns.cycle')}</TableHead>
            <TableHead>{t('connections.diagnostics.columns.connection')}</TableHead>
            <TableHead className="text-right">{t('connections.diagnostics.columns.errors')}</TableHead>
            <TableHead>{t('connections.diagnostics.columns.lastError')}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const health = diagnosticsHealth(row)
            const lastError = row.reader?.lastError ?? row.connection?.lastError
            return (
              <TableRow key={row.datasourceId}>
                <TableCell>
                  <span className="block max-w-48 truncate font-medium text-foreground">{row.name}</span>
                  <span className="font-mono text-3xs text-muted-foreground">{row.type}</span>
                </TableCell>
                <TableCell>
                  <Badge variant={HEALTH_BADGE[health]} className="whitespace-nowrap">
                    {t(`connections.diagnostics.states.${row.state}`)}
                  </Badge>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {row.reader ? `${row.reader.watched}/${row.tagCount}` : `—/${row.tagCount}`}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap tabular-nums">
                  {row.reader?.lastCycleMs === undefined
                    ? '—'
                    : `${row.reader.lastCycleMs} ms · ${time(row.reader.lastCycleAt)}`}
                </TableCell>
                <TableCell className="whitespace-nowrap">{connectionText(t, row)}</TableCell>
                <TableCell className="text-right tabular-nums">{row.reader?.errors ?? 0}</TableCell>
                <TableCell>
                  {lastError ? (
                    <span className={health === 'error' ? 'text-destructive' : 'text-muted-foreground'}>
                      {lastError}
                      {row.reader?.lastErrorAt && ` (${time(row.reader.lastErrorAt)})`}
                    </span>
                  ) : (
                    '—'
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
  )
}

/**
 * Button and dialog showing the health of every connection of the project:
 * whether values are being read, how long a cycle takes, the pooled
 * connection and the last error. Refreshes every few seconds while open.
 */
export function ConnectionDiagnosticsButton({ projectId }: { projectId: string }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const query = useDatasourceDiagnostics(projectId, open)
  const rows = query.data?.datasources ?? []
  return (
    <>
      <SimpleTooltip content={t('connections.diagnostics.button')}>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          onClick={() => setOpen(true)}
          className="size-7 text-muted-foreground hover:text-foreground"
          aria-label={t('connections.diagnostics.button')}
        >
          <Activity size={13} />
        </Button>
      </SimpleTooltip>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          aria-describedby={undefined}
          className="flex h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-none flex-col gap-0 overflow-hidden p-0"
        >
          <DialogBar title={t('connections.diagnostics.title')} />
          <div className="min-h-0 flex-1 flex flex-col p-4">
            {query.isError ? (
              <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border bg-card p-6">
                <p role="alert" className="text-sm text-destructive">
                  {getErrorMessage(query.error, t('connections.diagnostics.loadFailed'))}
                </p>
              </div>
            ) : query.isPending ? (
              <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border bg-card p-6">
                <p className="text-sm text-muted-foreground">{t('connections.diagnostics.loading')}</p>
              </div>
            ) : rows.length ? (
              <DiagnosticsTable rows={rows} />
            ) : (
              <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border bg-card p-6">
                <p className="text-sm text-muted-foreground">{t('connections.diagnostics.empty')}</p>
              </div>
            )}
          </div>
          {query.data && (
            <div className="flex h-10 shrink-0 items-center border-t border-border px-4">
              <p className="text-3xs text-muted-foreground">
                {t('connections.diagnostics.checkedAt', { time: time(query.data.checkedAt) })}
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
