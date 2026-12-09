import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogBar, DialogContent } from '@/common/components/ui/dialog'
import { Textarea } from '@/common/components/ui/textarea'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { useExecuteDatabaseQuery } from '../hooks'
import type { DatabaseSchemaTable, DatabaseType } from '../types'
import { getDatabaseConnectionErrorMessage } from '../utils/database-connection-errors'
import { schemaTableKey, tableSelectQuery } from '../utils/database-schema.utils'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { WORKSPACE_DIALOG_SIZE } from '@/common/components/ui/dialog-sizes'
import { cn } from '@/utils/cn'

interface DatabaseTableQueryDialogProps {
  projectId: string
  connectionId: string
  databaseType: DatabaseType
  table: DatabaseSchemaTable
  limit: 100 | 500
  autoRun: boolean
  onClose: () => void
}

export function DatabaseTableQueryDialog({
  projectId,
  connectionId,
  databaseType,
  table,
  limit,
  autoRun,
  onClose,
}: DatabaseTableQueryDialogProps) {
  const { t } = useTranslation()
  const [sql, setSql] = useState(() => tableSelectQuery(table, databaseType, limit))
  const query = useExecuteDatabaseQuery(projectId)
  const { mutate } = query
  const started = useRef(false)
  useEffect(() => {
    if (started.current || !autoRun) return
    started.current = true
    mutate({ connectionId, payload: { query: tableSelectQuery(table, databaseType, limit), maxRows: limit } })
  }, [autoRun, connectionId, databaseType, table, limit, mutate])

  const result = query.data
  const error = query.isError
    ? getDatabaseConnectionErrorMessage(t, query.error, 'databaseConnections.schema.queryFailed')
    : result && !result.success
      ? result.invalidReason
        ? t(`designer.dataTable.invalidReasons.${result.invalidReason}`, { token: result.invalidToken ?? '' })
        : result.detail || result.message || t('databaseConnections.schema.queryFailed')
      : null

  const runQuery = () => {
    query.reset()
    mutate({ connectionId, payload: { query: sql.trim(), maxRows: limit } })
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className={cn(WORKSPACE_DIALOG_SIZE, 'flex flex-col gap-0 border-0 p-0')}
      >
        <DialogBar
          title={t('databaseConnections.schema.queryTitle', { table: schemaTableKey(table) })}
          onClose={onClose}
          actions={
            <Button size="sm" disabled={query.isPending || !sql.trim()} onClick={runQuery}>
              {t(query.isPending ? 'databaseConnections.schema.queryRunning' : 'databaseConnections.schema.runQuery')}
            </Button>
          }
        />
        <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
          <p className="text-xs text-muted-foreground">{t('databaseConnections.schema.queryHint', { count: limit })}</p>
          <Textarea
            label="SQL"
            value={sql}
            onChange={(event) => setSql(event.target.value)}
            className="h-28 resize-none font-mono text-xs"
            disabled={query.isPending}
          />
          {query.isPending && (
            <p role="status" className="text-xs text-muted-foreground">
              {t('databaseConnections.schema.queryRunning')}
            </p>
          )}
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          {!query.isPending && result?.success && (
            <>
              <p role="status" className="text-xs text-muted-foreground">
                {t('databaseConnections.schema.querySummary', { count: result.rowCount, duration: result.durationMs })}
              </p>
              {result.truncated && (
                <p className="text-xs text-muted-foreground">{t('databaseConnections.schema.queryTruncated')}</p>
              )}
              {result.rows.length === 0 ? (
                <p className="text-xs text-muted-foreground">{t('databaseConnections.schema.queryEmpty')}</p>
              ) : (
                <Table wrapperClassName="scrollbar-visible">
                  <TableHeader className="sticky top-0 bg-card [&_tr]:bg-primary/10">
                    <TableRow>
                      {result.columns.map((column) => (
                        <TableHead key={column.key} className="h-9 whitespace-nowrap px-3">
                          {column.name}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.rows.map((row, index) => (
                      <TableRow key={index}>
                        {result.columns.map((column) => (
                          <SimpleTooltip key={column.key} content={String(row[column.key] ?? 'NULL')}>
                            <TableCell className="max-w-80 truncate whitespace-nowrap px-3 py-2 font-mono text-xs">
                              {row[column.key] === null || row[column.key] === undefined ? (
                                <span className="text-muted-foreground">NULL</span>
                              ) : (
                                String(row[column.key])
                              )}
                            </TableCell>
                          </SimpleTooltip>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
