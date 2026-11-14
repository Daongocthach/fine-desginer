import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, Loader2, Search, TriangleAlert } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Skeleton } from '@/common/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { cn } from '@/utils/cn'
import { useDataTableRows } from '../hooks/useDataTableRows'
import { useWidgetLocale } from '../hooks/useWidgetLocale'
import type { WidgetComponentProps } from '../types'
import {
  DATA_TABLE_SAMPLE,
  dataTableSettings,
  filterDataTableRows,
  formatDataTableCell,
  visibleDataTableColumns,
  type DataTableAlign,
} from '../utils/data-table.utils'
import { tableFilterText } from '../utils/table-filter.utils'
import { dataTableErrorKey } from '../utils/data-table-errors.utils'
import { SampleDataBadge } from './SampleData'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

const ALIGN_CLASS: Record<DataTableAlign, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
}

/**
 * DATA_TABLE: rows of a read-only SELECT on a project database connection.
 * The design canvas shows the last "run & load columns" preview (or sample
 * rows); preview and runtime load the rows and refresh them on an interval.
 * Search and paging work on the loaded rows.
 */
export function DataTableWidget({ widget, projectId, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const locale = useWidgetLocale()
  const settings = dataTableSettings(widget.config)
  const { live, configured, data, error, loading, fetching } = useDataTableRows(widget.id, projectId, settings)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const source = live ? (data ?? null) : (settings.preview ?? DATA_TABLE_SAMPLE)
  const sample = !live && !settings.preview
  const columns = source ? visibleDataTableColumns(settings.columns, source.columns) : []
  const filterText = tableFilterText(widget.config)
  const rows = source
    ? filterDataTableRows(filterDataTableRows(source.rows, columns, filterText, locale), columns, search, locale)
    : []
  const pageCount = Math.max(1, Math.ceil(rows.length / settings.pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageRows = rows.slice((currentPage - 1) * settings.pageSize, currentPage * settings.pageSize)
  const errorMessage = error ? t(dataTableErrorKey(error)) : null
  const interactive = Boolean(runtime)

  const status = !configured
    ? live
      ? t('widgets.dataTable.notConfigured')
      : null
    : live && !data && errorMessage
      ? null
      : live && !loading && data && data.rows.length === 0
        ? t('widgets.dataTable.empty')
        : rows.length === 0 && (search.trim() || filterText)
          ? t('widgets.dataTable.noMatch')
          : null

  const cellStyle = { height: settings.rowHeight }

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden border border-hmi-border-subtle text-hmi-text-secondary"
      style={{ borderRadius: 'inherit', fontSize: settings.fontSize }}
    >
      {sample && <SampleDataBadge />}

      {(settings.title || settings.showSearch) && (
        <div className="flex shrink-0 items-center gap-2 border-b border-hmi-border-subtle px-3 py-2 ">
          {settings.title && (
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-hmi-text ">{settings.title}</span>
          )}
          {fetching && live && (
            <Loader2
              className="size-3.5 shrink-0 animate-spin text-hmi-text-muted"
              aria-label={t('widgets.dataTable.refreshing')}
            />
          )}
          {settings.showSearch && (
            <div className={cn('ml-auto w-40 max-w-[50%] shrink-0', !settings.title && 'flex-1 max-w-none')}>
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(1)
                }}
                disabled={!interactive}
                placeholder={t('widgets.dataTable.searchPlaceholder')}
                aria-label={t('widgets.dataTable.searchLabel')}
                startIcon={<Search size={12} />}
                className="h-7 pl-7 text-xs"
              />
            </div>
          )}
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        {loading ? (
          <div className="space-y-2 p-3" role="status" aria-label={t('widgets.dataTable.loading')}>
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-5 w-full" />
            ))}
          </div>
        ) : live && !data && errorMessage ? (
          <div
            role="alert"
            className="flex h-full flex-col items-center justify-center gap-1.5 p-3 text-center text-xs text-hmi-bad"
          >
            <TriangleAlert className="size-5" aria-hidden />
            <span>{errorMessage}</span>
          </div>
        ) : status ? (
          <div
            role="status"
            className="flex h-full items-center justify-center p-3 text-center text-xs text-hmi-text-muted "
          >
            {status}
          </div>
        ) : (
          <Table wrapperClassName="table-scroll h-full" className="text-[1em]">
            {settings.showHeader && (
              <TableHeader className="sticky top-0 z-[1] bg-hmi-surface-muted ">
                <TableRow>
                  {columns.map((column) => (
                    <TableHead
                      key={column.key}
                      style={cellStyle}
                      className={cn(
                        'whitespace-nowrap px-3 py-0 text-[0.92em] font-semibold text-hmi-text-secondary ',
                        ALIGN_CLASS[column.align],
                      )}
                    >
                      {column.label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
            )}
            <TableBody>
              {pageRows.map((row, index) => (
                <TableRow key={(currentPage - 1) * settings.pageSize + index}>
                  {columns.map((column) => (
                    <SimpleTooltip key={column.key} content={formatDataTableCell(row[column.key], locale)}>
                      <TableCell
                        style={cellStyle}
                        className={cn('max-w-[24em] truncate px-3 py-0', ALIGN_CLASS[column.align])}
                      >
                        {formatDataTableCell(row[column.key], locale)}
                      </TableCell>
                    </SimpleTooltip>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {live && data && errorMessage && (
        <p
          role="alert"
          className="shrink-0 truncate border-t border-hmi-bad/25 bg-hmi-bad/10 px-3 py-1 text-2xs text-hmi-bad"
        >
          {t('widgets.dataTable.refreshFailed', { message: errorMessage })}
        </p>
      )}

      {(rows.length > settings.pageSize || (live && data?.truncated)) && (
        <div className="flex shrink-0 items-center gap-2 border-t border-hmi-border-subtle px-3 py-1 text-2xs text-hmi-text-muted">
          <span className="min-w-0 flex-1 truncate">
            {rows.length > 0 &&
              t('widgets.dataTable.rowsSummary', {
                from: (currentPage - 1) * settings.pageSize + 1,
                to: Math.min(currentPage * settings.pageSize, rows.length),
                total: rows.length,
              })}
            {live && data?.truncated && (
              <span className="ml-1.5 text-hmi-warn">{t('widgets.dataTable.truncated', { count: data.rowCount })}</span>
            )}
          </span>
          {pageCount > 1 && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="size-6"
                disabled={!interactive || currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
                aria-label={t('widgets.dataTable.prevPage')}
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <span className="tabular-nums">
                {currentPage} / {pageCount}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="size-6"
                disabled={!interactive || currentPage >= pageCount}
                onClick={() => setPage(currentPage + 1)}
                aria-label={t('widgets.dataTable.nextPage')}
              >
                <ChevronRight className="size-3.5" />
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  )
}
