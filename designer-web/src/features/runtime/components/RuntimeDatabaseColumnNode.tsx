import { Copy, Pencil } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@/common/components/ui/context-menu'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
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

/** One column of a runtime table, as a compact tree row: name, key/constraint badge, and type. */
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
        <li
          onClick={onSelect}
          className={cn(
            'flex min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-2xs transition-colors hover:bg-accent/60',
            isSelected && 'bg-accent text-accent-foreground',
          )}
        >
          <span className="flex min-w-0 flex-1 items-center gap-1.5">
            <SimpleTooltip content={column.name}>
              <span className="min-w-0 truncate font-mono font-medium text-foreground">{column.name}</span>
            </SimpleTooltip>
            {column.primaryKey && (
              <SimpleTooltip content={t('runtime.database.tree.primaryKey')}>
                <span className="shrink-0 rounded bg-warning/15 px-1 py-0.5 text-3xs leading-none font-bold text-warning">
                  PK
                </span>
              </SimpleTooltip>
            )}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <span className="font-mono text-3xs uppercase text-muted-foreground">{column.type || 'TEXT'}</span>
            {!column.primaryKey && column.notNull && (
              <SimpleTooltip content="NOT NULL">
                <span className="rounded bg-destructive/10 px-1 py-0.5 text-3xs leading-none font-bold text-destructive">
                  NN
                </span>
              </SimpleTooltip>
            )}
          </span>
        </li>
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

/** Compact tree list of columns shown under an expanded runtime table. */
export function ColumnGrid({ children }: { children: React.ReactNode }) {
  return <ul className="space-y-0.5 py-0.5">{children}</ul>
}
