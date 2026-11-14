import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, Loader2, Search } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { cn } from '@/utils/cn'
import { useHttpTableRows } from '../hooks/useHttpTableRows'
import type { WidgetComponentProps } from '../types'
import { widgetText } from '../utils/widget-values.utils'
import { filterHttpTableRows, httpTableCellView } from '../utils/http-table.utils'
import { HttpTableCell } from './HttpTableCell'
import { SampleDataBadge } from './SampleData'
import { tableFilterText } from '../utils/table-filter.utils'

/**
 * HTTP_TABLE: rows of a saved HTTP_API datasource, one column per configured path. The runtime (and the
 * preview) call the datasource and refresh it on the configured interval; the design canvas shows only the
 * column headers. Search and paging work on the loaded rows. With a title or subtitle the widget draws a
 * panel header (text left, search right); without one the search fills its own bar.
 */
export function HttpTableWidget({ widget, projectId, runtime }: WidgetComponentProps) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language === 'zh' ? 'zh-CN' : i18n.language === 'vi' ? 'vi-VN' : 'en-GB'
  const { settings, rows, error, loading, configured } = useHttpTableRows(
    widget.id,
    projectId,
    widget.config,
    Boolean(runtime),
  )
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const live = configured
  const allRows = rows ?? []
  const filtered = filterHttpTableRows(
    filterHttpTableRows(allRows, settings.columns, tableFilterText(widget.config)),
    settings.columns,
    search,
  )
  const pageCount = Math.max(1, Math.ceil(filtered.length / settings.pageSize))
  const currentPage = Math.min(page, pageCount)
  const pageRows = filtered.slice((currentPage - 1) * settings.pageSize, currentPage * settings.pageSize)
  const hasHeader = settings.showHeader && Boolean(settings.title || settings.subtitle)

  const message = !settings.datasource
    ? t('widgets.httpTable.noDatasource')
    : settings.columns.length === 0
      ? t('widgets.httpTable.noColumns')
      : !live
        ? t('widgets.httpTable.notRunning')
        : error && rows === null
          ? error === 'not-a-list'
            ? t('widgets.httpTable.notList')
            : error
          : rows !== null && allRows.length === 0
            ? t('widgets.httpTable.empty')
            : null

  const searchBox = settings.showSearch && (
    <div className={cn('relative min-w-0', hasHeader ? 'w-[22.8em] shrink' : 'flex-1')}>
      <Search
        className="pointer-events-none absolute top-1/2 left-[0.8em] size-[1.1em] -translate-y-1/2 text-hmi-text-muted"
        aria-hidden="true"
      />
      <input
        value={search}
        onChange={(event) => {
          setSearch(event.target.value)
          setPage(1)
        }}
        placeholder={t('widgets.httpTable.search')}
        aria-label={t('widgets.httpTable.search')}
        className={cn(
          'w-full rounded-md border border-hmi-border bg-[color-mix(in_oklab,var(--hmi-surface-muted)_45%,transparent)] pr-[0.8em] pl-[2.4em] font-semibold text-hmi-text outline-none placeholder:text-hmi-text-muted focus:border-hmi-accent',
          hasHeader ? 'h-[3.5em]' : 'h-[2.3em]',
        )}
      />
    </div>
  )
  const spinner = loading && (
    <Loader2 className="size-[1.1em] shrink-0 animate-spin text-hmi-text-muted" aria-hidden="true" />
  )

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden border border-hmi-border-subtle text-hmi-text-secondary"
      style={{ borderRadius: 'inherit', fontSize: settings.fontSize }}
    >
      {!live && <SampleDataBadge />}

      {hasHeader ? (
        <div
          className="flex min-h-[8.1em] shrink-0 items-center gap-[0.9em] border-b border-hmi-border-subtle py-[1em] pl-[1.75em]"
          style={{ paddingRight: `calc(1.75em + ${settings.headerInsetRight}px)` }}
        >
          <div className="min-w-0 flex-1">
            {settings.title && (
              <h3 className="truncate text-[1.75em] leading-tight font-bold text-hmi-text">
                {widgetText(settings.title)}
              </h3>
            )}
            {settings.subtitle && (
              <p className="mt-[0.3em] truncate text-[1.15em] text-hmi-text-secondary">{widgetText(settings.subtitle)}</p>
            )}
          </div>
          {spinner}
          {searchBox}
        </div>
      ) : (
        (settings.showSearch || loading) && (
          <div className="flex shrink-0 items-center gap-2 border-b border-hmi-border-subtle px-3 py-2">
            {searchBox}
            {spinner}
          </div>
        )
      )}

      <div className="min-h-0 flex-1 overflow-auto">
        {settings.columns.length > 0 && (
          <Table wrapperClassName="h-full rounded-none border-0 bg-transparent" className="text-[1em]">
            <TableHeader>
              <TableRow className="border-hmi-border-subtle bg-[color-mix(in_oklab,var(--hmi-surface-muted)_25%,transparent)]">
                {settings.columns.map((column) => (
                  <TableHead
                    key={column.path}
                    className="h-[4.15em] px-[1.3em] text-[0.95em] font-bold tracking-normal text-hmi-text-secondary uppercase"
                  >
                    {column.title}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((row, index) => (
                <TableRow
                  key={index}
                  className="border-hmi-border-subtle"
                  style={settings.rowHeight ? { height: settings.rowHeight } : undefined}
                >
                  {settings.columns.map((column) => (
                    <TableCell key={column.path} className="px-[1.15em] py-[0.9em] text-[1.15em] text-hmi-text">
                      <HttpTableCell view={httpTableCellView(row, column, locale)} />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {message && <p className="px-3 py-4 text-center text-[0.9em] text-hmi-text-muted">{message}</p>}
      </div>

      {filtered.length > settings.pageSize && (
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-hmi-border-subtle px-3 py-1.5 text-xs">
          <span className="tabular-nums">
            {currentPage} / {pageCount}
          </span>
          <Button
            variant="ghost"
            size="icon-xs"
            disabled={currentPage <= 1}
            onClick={() => setPage(currentPage - 1)}
            aria-label={t('widgets.httpTable.previousPage')}
          >
            <ChevronLeft size={13} />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            disabled={currentPage >= pageCount}
            onClick={() => setPage(currentPage + 1)}
            aria-label={t('widgets.httpTable.nextPage')}
          >
            <ChevronRight size={13} />
          </Button>
        </div>
      )}
    </div>
  )
}
