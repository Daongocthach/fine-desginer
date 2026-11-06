import { CircleDot, Copy, Key, Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/common/components/ui/context-menu'
import { cn } from '@/utils/cn'
import type { RuntimeColumnSchema, RuntimeSchemaTable } from '../types/runtime.types'
import { generateSqlScript } from '../utils/runtime-sql.utils'

interface ColumnNodeProps {
  table: RuntimeSchemaTable
  column: RuntimeColumnSchema
  canManage: boolean
  isSelected: boolean
  onSelect: () => void
  onCopy: (text: string) => void
  onOpenQueryTool: (options: { sql: string; autoRun?: boolean }) => void
}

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
        <div
          onClick={onSelect}
          className={cn(
            'flex cursor-pointer items-center justify-between rounded px-1.5 py-0.5 font-mono text-2xs transition-colors hover:bg-muted/50',
            isSelected && 'bg-accent/60 text-accent-foreground font-medium',
          )}
        >
          <div className="flex min-w-0 items-center gap-1.5">
            {column.primaryKey ? (
              <Key className="size-3 shrink-0 text-warning" />
            ) : (
              <CircleDot className="size-2.5 shrink-0 text-muted-foreground/60" />
            )}
            <span className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">{column.name}</span>
          </div>
          <div className="flex items-center gap-1 text-3xs text-muted-foreground shrink-0 tabular-nums">
            <span>{column.type || 'TEXT'}</span>
            {column.primaryKey && <span className="font-semibold text-warning">PK</span>}
            {column.notNull && <span className="text-destructive">*</span>}
          </div>
        </div>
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
