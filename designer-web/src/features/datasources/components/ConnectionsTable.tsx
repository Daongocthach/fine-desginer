import { Pencil, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { SortableHeaderButton } from '@/common/components/data-table'
import { Button } from '@/common/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import type { SortState } from '@/hooks/useSortState'
import type { ConnectionStatusMap } from '../hooks/useDatasources'
import type { Datasource } from '../types'
import { connectionEndpoint, protocolLabel, type ConnectionSortField } from '../utils/connection.utils'
import { ConnectionStatusBadge } from './ConnectionStatusBadge'

interface ConnectionsTableProps {
  datasources: readonly Datasource[]
  statuses?: ConnectionStatusMap
  sort: SortState<ConnectionSortField>
  onSort: (field: ConnectionSortField) => void
  onEdit: (datasource: Datasource) => void
  onDelete: (datasource: Datasource) => void
}

const headClassName = 'py-3.5 px-4 font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap' as const

export function ConnectionsTable({ datasources, statuses, sort, onSort, onEdit, onDelete }: ConnectionsTableProps) {
  const { t } = useTranslation()
  const sortable = (field: ConnectionSortField, label: string, className?: string) => (
    <SortableHeaderButton
      activeOrder={sort.field === field ? sort.order : undefined}
      onSort={() => onSort(field)}
      className={className}
    >
      {label}
    </SortableHeaderButton>
  )
  const ariaSort = (field: ConnectionSortField) =>
    sort.field === field ? (sort.order === 'asc' ? 'ascending' : 'descending') : undefined

  return (
    <Table wrapperClassName="flex-1 overflow-auto min-h-[220px]" className="w-full min-w-[850px] text-left">
      <TableHeader className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 dark:bg-[#09101d] dark:border-slate-800/90 backdrop-blur shadow-xs">
        <TableRow className="border-b border-slate-200 dark:border-slate-800/90 hover:bg-transparent">
          <TableHead className={`${headClassName} min-w-[200px]`} aria-sort={ariaSort('name')}>
            {sortable('name', t('connections.columns.name'))}
          </TableHead>
          <TableHead className={`${headClassName} min-w-[130px]`} aria-sort={ariaSort('type')}>
            {sortable('type', t('connections.columns.protocol'))}
          </TableHead>
          <TableHead className={`${headClassName} min-w-[220px]`} aria-sort={ariaSort('endpoint')}>
            {sortable('endpoint', t('connections.columns.endpoint'))}
          </TableHead>
          <TableHead className={`${headClassName} text-right min-w-[90px]`} aria-sort={ariaSort('projectCount')}>
            {sortable('projectCount', t('connections.columns.projects'), 'ml-auto')}
          </TableHead>
          <TableHead className={`${headClassName} text-right min-w-[90px]`} aria-sort={ariaSort('tags')}>
            {sortable('tags', t('connections.columns.tags'), 'ml-auto')}
          </TableHead>
          <TableHead className={`${headClassName} min-w-[120px]`}>{t('connections.columns.status')}</TableHead>
          <TableHead className={`${headClassName} text-right min-w-[100px]`}>{t('table.actions')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {datasources.map((datasource) => (
          <TableRow key={datasource.id} className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/30">
            <TableCell className="py-3 px-4">
              <span className="font-semibold text-sm text-slate-900 dark:text-white">{datasource.name}</span>
            </TableCell>
            <TableCell className="py-3 px-4 whitespace-nowrap">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {protocolLabel(datasource.type)}
              </span>
            </TableCell>
            <TableCell className="py-3 px-4 max-w-72 truncate font-mono text-xs text-slate-600 dark:text-slate-400">
              {connectionEndpoint(datasource) ?? '—'}
            </TableCell>
            <TableCell className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {datasource.projectCount ?? 0}
              </span>
            </TableCell>
            <TableCell className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {datasource._count?.tags ?? 0}
              </span>
            </TableCell>
            <TableCell className="py-3 px-4 whitespace-nowrap">
              <ConnectionStatusBadge status={statuses?.[datasource.id]} />
            </TableCell>
            <TableCell className="py-3 px-4 text-right whitespace-nowrap">
              <div className="flex justify-end gap-1">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onEdit(datasource)}
                  aria-label={t('connections.actions.editNamed', { name: datasource.name })}
                  title={t('common.edit')}
                  className="h-8 w-8 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  <Pencil size={14} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onDelete(datasource)}
                  aria-label={t('connections.actions.deleteNamed', { name: datasource.name })}
                  title={t('common.delete')}
                  className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:text-rose-300 dark:hover:bg-rose-950/40"
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
