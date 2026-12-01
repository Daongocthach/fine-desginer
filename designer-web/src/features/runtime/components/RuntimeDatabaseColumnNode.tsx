import { Copy, Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/common/components/ui/context-menu'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { cn } from '@/utils/cn'
import type { RuntimeColumnSchema, RuntimeSchemaTable } from '../types/runtime.types'
import { generateSqlScript } from '../utils/runtime-sql.utils'

const DASH = <span className="text-muted-foreground/60">–</span>
const CELL = 'px-2 py-1.5 text-2xs'

interface ColumnNodeProps {
  table: RuntimeSchemaTable
  column: RuntimeColumnSchema
  canManage: boolean
  isSelected: boolean
  onSelect: () => void
  onCopy: (text: string) => void
  onOpenQueryTool: (options: { sql: string; autoRun?: boolean }) => void
}

/** One column of a runtime table, as a row of the column grid: name, key, type and constraint. */
export function ColumnNode({
  table,
  column,
  canManage,
  isSelected,
  onSelect,
  onCopy,
  onOpenQueryTool,
}: ColumnNodeProps) {
  const { t } = useTranslation()

  return (
    <ContextMenu modal={false}>
      <ContextMenuTrigger asChild>
        <TableRow
          onClick={onSelect}
          className={cn('cursor-pointer hover:bg-accent/50', isSelected && 'bg-accent text-accent-foreground')}
        >
          <TableCell className={cn(CELL, 'max-w-0 truncate font-semibold text-foreground')}>{column.name}</TableCell>
          <TableCell className={cn(CELL, 'border-l border-border text-center')}>
            {column.primaryKey ? (
              <span className="rounded bg-warning/15 px-1.5 py-0.5 text-3xs font-bold text-warning">PK</span>
            ) : (
              DASH
            )}
          </TableCell>
          <TableCell className={cn(CELL, 'border-l border-border text-center font-mono text-3xs uppercase')}>
            {column.type || 'TEXT'}
          </TableCell>
          <TableCell className={cn(CELL, 'border-l border-border text-center')}>
            {column.primaryKey ? (
              <span className="text-3xs whitespace-nowrap">{t('runtime.database.tree.primaryKey')}</span>
            ) : column.notNull ? (
              <span className="rounded bg-destructive/10 px-1.5 py-0.5 text-3xs font-bold whitespace-nowrap text-destructive">
                NOT NULL
              </span>
            ) : (
              DASH
            )}
          </TableCell>
        </TableRow>
      </ContextMenuTrigger>

      {canManage && (
        <ContextMenuContent className="w-52">
          <ContextMenuItem onClick={() => onCopy(column.name)}>
            <Copy className="size-3.5 mr-2" />
            {t('runtime.database.menu.copyName')}
          </ContextMenuItem>
          <ContextMenuItem
            onClick={() =>
              onOpenQueryTool({
                sql: generateSqlScript('RENAME_COLUMN', { table, columnName: column.name }),
                autoRun: false,
              })
            }
          >
            <Pencil className="size-3.5 mr-2" />
            {t('runtime.database.menu.renameColumn')}
          </ContextMenuItem>
        </ContextMenuContent>
      )}
    </ContextMenu>
  )
}

/** Bordered column grid shown under an expanded runtime table. */
export function ColumnGrid({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation()
  const head = 'h-auto px-2 py-1.5 text-3xs font-bold normal-case tracking-normal text-foreground'

  return (
    <Table wrapperClassName="h-auto flex-none overflow-hidden" className="table-fixed text-2xs">
      <colgroup>
        <col />
        <col className="w-10" />
        <col className="w-[4.5rem]" />
        <col className="w-[5.5rem]" />
      </colgroup>
      <TableHeader className="bg-primary/10">
        <TableRow className="hover:bg-transparent">
          <TableHead className={cn(head, 'text-left')}>{t('runtime.database.columnName')}</TableHead>
          <TableHead className={cn(head, 'border-l border-border text-center')}>
            {t('runtime.database.tree.key')}
          </TableHead>
          <TableHead className={cn(head, 'border-l border-border text-center')}>
            {t('runtime.database.columnType')}
          </TableHead>
          <TableHead className={cn(head, 'border-l border-border text-center')}>
            {t('runtime.database.tree.constraints')}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>{children}</TableBody>
    </Table>
  )
}
