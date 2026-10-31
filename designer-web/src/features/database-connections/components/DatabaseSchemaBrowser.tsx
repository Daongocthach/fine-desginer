import { ChevronDown, ChevronRight, Eye, MoreHorizontal, RefreshCw, Search, Table2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/common/components/ui/collapsible'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/common/components/ui/dropdown-menu'
import { DatabaseTableQueryDialog } from './DatabaseTableQueryDialog'
import { Input } from '@/common/components/ui/input'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { useDatabaseSchema } from '../hooks'
import type { DatabaseSchemaTable, DatabaseType } from '../types'
import { databaseTestErrorKey, getDatabaseConnectionErrorMessage } from '../utils/database-connection-errors'
import { filterSchemaTables, schemaTableKey } from '../utils/database-schema.utils'

interface DatabaseSchemaBrowserProps {
  projectId: string
  connectionId: string
  databaseType?: DatabaseType
}

/** Tables, views and their columns of a saved connection, inside its sidebar card. */
export function DatabaseSchemaBrowser({
  projectId,
  connectionId,
  databaseType = 'POSTGRESQL',
}: DatabaseSchemaBrowserProps) {
  const { t } = useTranslation()
  const query = useDatabaseSchema(projectId, connectionId, true)
  const [selection, setSelection] = useState<{
    table: DatabaseSchemaTable
    limit: 100 | 500
    autoRun: boolean
  } | null>(null)
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set())

  const result = query.data
  const tables = useMemo(() => (result?.success ? result.tables : []), [result])
  const term = search.trim()
  const visible = useMemo(() => filterSchemaTables(tables, term), [tables, term])
  const showSchema = useMemo(() => new Set(tables.map((table) => table.schema)).size > 1, [tables])
  const viewCount = tables.filter((table) => table.kind === 'VIEW').length

  const toggle = (key: string) =>
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const refreshing = query.isFetching
  const errorText = query.isError
    ? getDatabaseConnectionErrorMessage(t, query.error, 'databaseConnections.schema.loadError')
    : result && !result.success
      ? t('databaseConnections.schema.failed', { message: t(databaseTestErrorKey(result.errorCode)) })
      : null

  return (
    <>
      <div className="space-y-2 rounded-lg border border-border bg-background p-2">
        <div className="flex items-center gap-1.5">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('databaseConnections.schema.searchPlaceholder')}
            aria-label={t('databaseConnections.schema.searchPlaceholder')}
            startIcon={<Search className="size-3.5" />}
            className="h-7 text-xs"
            disabled={!result?.success}
          />
          <SimpleTooltip content={t('databaseConnections.schema.refresh')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => void query.refetch()}
              disabled={refreshing}
              aria-label={t('databaseConnections.schema.refresh')}
              className="size-7 shrink-0 text-muted-foreground hover:text-foreground"
            >
              <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} />
            </Button>
          </SimpleTooltip>
        </div>

        {query.isPending ? (
          <p className="flex items-center gap-1.5 px-1 py-2 text-2xs text-muted-foreground" role="status">
            <Spinner className="size-3" />
            {t('databaseConnections.schema.loading')}
          </p>
        ) : errorText ? (
          <p className="px-1 py-1 text-2xs leading-snug text-destructive" role="alert">
            {errorText}
          </p>
        ) : (
          <>
            <p className="px-1 text-3xs text-muted-foreground">
              {t('databaseConnections.schema.summary', {
                tables: tables.length - viewCount,
                views: viewCount,
              })}
            </p>
            {result?.truncated && (
              <p className="px-1 text-3xs text-warning" role="note">
                {t('databaseConnections.schema.truncated')}
              </p>
            )}
            {tables.length === 0 ? (
              <p className="px-1 py-1 text-2xs text-muted-foreground">{t('databaseConnections.schema.empty')}</p>
            ) : visible.length === 0 ? (
              <p className="px-1 py-1 text-2xs text-muted-foreground">{t('databaseConnections.schema.noMatch')}</p>
            ) : (
              <ul
                className="max-h-80 space-y-0.5 overflow-y-auto pr-0.5"
                aria-label={t('databaseConnections.schema.title')}
              >
                {visible.map(({ table, columns }) => {
                  const key = schemaTableKey(table)
                  // Searching opens the matching tables so their columns are visible.
                  const open = term !== '' || expanded.has(key)
                  return (
                    <SchemaTableItem
                      key={key}
                      table={table}
                      columns={columns}
                      open={open}
                      showSchema={showSchema}
                      onToggle={() => toggle(key)}
                      onSelect={(limit, autoRun) => setSelection({ table, limit, autoRun })}
                    />
                  )
                })}
              </ul>
            )}
          </>
        )}
      </div>
      {selection && (
        <DatabaseTableQueryDialog
          key={`${connectionId}:${schemaTableKey(selection.table)}`}
          projectId={projectId}
          connectionId={connectionId}
          databaseType={databaseType}
          table={selection.table}
          limit={selection.limit}
          autoRun={selection.autoRun}
          onClose={() => setSelection(null)}
        />
      )}
    </>
  )
}

function SchemaTableItem({
  table,
  columns,
  open,
  showSchema,
  onToggle,
  onSelect,
}: {
  table: DatabaseSchemaTable
  columns: DatabaseSchemaTable['columns']
  open: boolean
  showSchema: boolean
  onToggle: () => void
  onSelect: (limit: 100 | 500, autoRun: boolean) => void
}) {
  const { t } = useTranslation()
  const [menuOpen, setMenuOpen] = useState(false)
  const Icon = table.kind === 'VIEW' ? Eye : Table2
  const kindLabel = table.kind === 'VIEW' ? t('databaseConnections.schema.view') : t('databaseConnections.schema.table')
  const columnCount = t('databaseConnections.schema.columnCount', { count: table.columns.length })
  return (
    <Collapsible asChild open={open} onOpenChange={onToggle}>
      <li>
        <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
          <div
            className="flex items-center"
            onContextMenu={(event) => {
              event.preventDefault()
              event.stopPropagation()
              setMenuOpen(true)
            }}
            onKeyDown={(event) => {
              if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
                event.preventDefault()
                event.stopPropagation()
                setMenuOpen(true)
              }
            }}
          >
            <SimpleTooltip content={`${table.schema}.${table.name}`}>
              <CollapsibleTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  aria-label={`${kindLabel} ${table.schema}.${table.name}, ${columnCount}`}
                  className="h-7 w-full justify-start gap-1.5 px-1.5 text-xs font-normal"
                >
                  {open ? (
                    <ChevronDown className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                  ) : (
                    <ChevronRight className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                  )}
                  <Icon
                    className={cn('size-3.5 shrink-0', table.kind === 'VIEW' ? 'text-primary' : 'text-info')}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 truncate text-left">
                    {showSchema && <span className="text-muted-foreground">{table.schema}.</span>}
                    <span className="font-medium text-foreground">{table.name}</span>
                  </span>
                  <span className="shrink-0 text-3xs text-muted-foreground">{columnCount}</span>
                </Button>
              </CollapsibleTrigger>
            </SimpleTooltip>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="shrink-0"
                aria-label={t('databaseConnections.schema.tableActions', { table: schemaTableKey(table) })}
              >
                <MoreHorizontal className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
          </div>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onSelect(100, true)}>
              {t('databaseConnections.schema.selectRows', { count: 100 })}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onSelect(500, true)}>
              {t('databaseConnections.schema.selectRows', { count: 500 })}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onSelect(100, false)}>
              {t('databaseConnections.schema.editSelect')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <CollapsibleContent asChild>
          <ul className="mb-1 ml-[22px] space-y-px border-l border-border pl-2">
            {columns.map((column) => (
              <li key={column.name} className="flex min-w-0 items-center gap-2 py-0.5 text-2xs">
                <SimpleTooltip content={column.name}>
                  <span className="min-w-0 flex-1 truncate font-mono text-foreground">{column.name}</span>
                </SimpleTooltip>
                <span className="shrink-0 truncate font-mono text-3xs text-muted-foreground">
                  {column.dataType}
                  {column.nullable && (
                    <SimpleTooltip content={t('databaseConnections.schema.nullable')}>
                      <span className="ml-1 text-muted-foreground/70">?</span>
                    </SimpleTooltip>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </CollapsibleContent>
      </li>
    </Collapsible>
  )
}
