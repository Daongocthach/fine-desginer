import { useState } from 'react'
import { AlertCircle, CheckCircle2, Clock, Download, Info, Table as TableIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { saveBlob } from '@/features/projects/utils/release.utils'
import type { RuntimeSqlResponseDto, RuntimeSqlResultDto } from '../types/runtime.types'
import { exportSqlResultsToCsv, formatSqlCell } from '../utils/runtime-sql.utils'

export interface RuntimeQueryResultsProps {
  response: RuntimeSqlResponseDto | null
  error: { message: string; statementIndex?: number; startLine?: number } | null
}

/**
 * Result display for executed SQL queries:
 * Tabs for each statement with row data, data table with NULL distinction,
 * CSV download, and a Messages tab with statement details.
 */
export function RuntimeQueryResults({ response, error }: RuntimeQueryResultsProps) {
  const { t } = useTranslation()

  const resultsWithRows = response?.results.filter((r) => r.columns.length > 0) ?? []
  const [activeTab, setActiveTab] = useState<string>('result-0')

  const handleDownloadCsv = (result: RuntimeSqlResultDto) => {
    const csv = exportSqlResultsToCsv(result.columns, result.rows)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    saveBlob(blob, `query_result_${result.index + 1}.csv`)
  }

  if (error) {
    return (
      <div className="flex h-full min-h-0 flex-col bg-background">
        <div className="flex items-center gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-xs font-medium text-destructive">
          <AlertCircle className="size-4 shrink-0" />
          <span>{t('runtime.sqlTool.messages')}</span>
        </div>
        <div className="flex-1 overflow-auto p-4 space-y-2 font-mono text-xs">
          <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-destructive">
            <div className="font-semibold">{error.message}</div>
            {typeof error.startLine === 'number' && (
              <div className="mt-1 text-2xs opacity-90">
                {t('runtime.sqlTool.errorLine', { line: error.startLine, statement: (error.statementIndex ?? 0) + 1 })}
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  if (!response) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-muted-foreground border-t border-border bg-muted/20">
        {t('runtime.sqlTool.readyToExecute')}
      </div>
    )
  }

  const currentResultIndex = activeTab.startsWith('result-') ? parseInt(activeTab.replace('result-', ''), 10) : -1
  const currentResult = resultsWithRows[currentResultIndex]

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      {/* Tabs Bar */}
      <div className="flex items-center justify-between border-b border-border bg-background px-3 text-sm">
        <div className="flex items-center gap-2 overflow-x-auto py-2">
          {resultsWithRows.map((res, i) => {
            const tabId = `result-${i}`
            const isActive = activeTab === tabId || (activeTab === 'result-0' && i === 0)
            return (
              <div key={res.index} className={isActive ? 'border-b-2 border-primary' : 'border-b-2 border-transparent'}>
                <Button
                  aria-pressed={isActive}
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setActiveTab(tabId)}
                  className="h-10 gap-2 px-3 text-sm font-semibold"
                >
                  <TableIcon className="size-3.5 text-primary" />
                  <span>{t('runtime.sqlTool.resultTab', { index: i + 1 })}</span>
                  <span className="text-2xs text-muted-foreground tabular-nums">({res.rows.length})</span>
                  {res.truncated && (
                    <Badge variant="warning" className="h-4 px-1 text-3xs font-normal">
                      {t('runtime.sqlTool.truncatedBadge')}
                    </Badge>
                  )}
                </Button>
              </div>
            )
          })}

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setActiveTab('messages')}
            className="h-10 gap-2 px-3 text-sm font-semibold"
          >
            <Info className="size-3.5" />
            <span>{t('runtime.sqlTool.messages')}</span>
            <Badge variant="outline" className="h-4 px-1 text-3xs tabular-nums">
              {response.durationMs}ms
            </Badge>
          </Button>
        </div>

        {currentResult && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => handleDownloadCsv(currentResult)}
            className="h-9 shrink-0 gap-2 text-sm"
          >
            <Download className="size-3" />
            <span>{t('runtime.sqlTool.downloadCsv')}</span>
          </Button>
        )}
      </div>

      {/* Tab Contents */}
      <div className="flex min-h-0 flex-1 flex-col p-3 pt-0">
        {activeTab !== 'messages' && currentResult ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card">
            {currentResult.truncated && (
              <div className="sticky top-0 z-20 border-b border-warning/30 bg-warning/10 px-3 py-1 text-2xs text-warning">
                {t('runtime.sqlTool.truncated', { count: currentResult.rows.length })}
              </div>
            )}
            <Table wrapperClassName="border-0 rounded-none" className="text-left text-sm">
              <TableHeader className="sticky top-0 z-10 bg-card [&_tr]:bg-muted/80">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="h-auto w-10 border-r border-border/50 px-2 py-1.5 text-center text-3xs font-semibold text-muted-foreground">
                    #
                  </TableHead>
                  {currentResult.columns.map((col, colIdx) => (
                    <TableHead
                      key={`${colIdx}-${col}`}
                      className="h-10 whitespace-nowrap border-r border-border/50 px-4 py-2 text-xs font-semibold uppercase text-foreground"
                    >
                      {col}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody className="divide-border/40">
                {currentResult.rows.length === 0 ? (
                  <TableRow className="hover:bg-transparent">
                    <TableCell
                      colSpan={currentResult.columns.length + 1}
                      className="px-3 py-4 text-center font-sans text-xs italic text-muted-foreground"
                    >
                      {t('runtime.sqlTool.noRowsReturned')}
                    </TableCell>
                  </TableRow>
                ) : (
                  currentResult.rows.map((row, rowIdx) => (
                    <TableRow key={rowIdx} className="hover:bg-muted/40">
                      <TableCell className="w-10 select-none border-r border-border/50 px-2 py-1 text-center text-3xs tabular-nums text-muted-foreground">
                        {rowIdx + 1}
                      </TableCell>
                      {row.map((cell, cellIdx) => {
                        const { isNull, text } = formatSqlCell(cell)
                        return (
                          <TableCell key={cellIdx} className="max-w-xs border-r border-border/40 px-4 py-2.5">
                            {isNull ? (
                              <span className="select-none italic text-muted-foreground/60">NULL</span>
                            ) : (
                              <SimpleTooltip content={text.length > 40 ? text : undefined}>
                                <span className="block truncate">{text}</span>
                              </SimpleTooltip>
                            )}
                          </TableCell>
                        )
                      })}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        ) : (
          /* Messages Tab */
          <div className="min-h-0 flex-1 overflow-auto p-4 space-y-3 font-mono text-xs">
            <div className="flex items-center gap-2 text-success font-semibold">
              <CheckCircle2 className="size-4 shrink-0" />
              <span>{t('runtime.sqlTool.batchSuccess', { count: response.results.length })}</span>
              <span className="text-2xs text-muted-foreground font-normal">({response.durationMs} ms)</span>
            </div>

            <div className="space-y-2 pt-2">
              {response.results.map((res) => (
                <div key={res.index} className="rounded-md border border-border bg-card p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-2xs text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      #{res.index + 1} (Line {res.startLine})
                    </span>
                    <span className="flex items-center gap-1 tabular-nums">
                      <Clock className="size-3" />
                      {res.durationMs} ms
                    </span>
                  </div>

                  <pre className="overflow-x-auto rounded bg-muted/60 p-2 text-2xs text-foreground font-mono">
                    {res.statement}
                  </pre>

                  <div className="flex flex-wrap items-center gap-3 text-2xs text-muted-foreground pt-1">
                    {res.changes !== null && <span>{t('runtime.sqlTool.changes', { count: res.changes })}</span>}
                    {res.lastInsertRowid !== null && (
                      <span>{t('runtime.sqlTool.lastInsertId', { id: res.lastInsertRowid })}</span>
                    )}
                    {res.columns.length > 0 && <span>{t('runtime.sqlTool.rowCount', { count: res.rows.length })}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
