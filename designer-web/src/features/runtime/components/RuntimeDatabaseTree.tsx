import { useState } from 'react'
import {
  Archive,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Copy,
  Database,
  FileCode,
  Folder,
  FolderOpen,
  Key,
  Pencil,
  Play,
  Plus,
  RotateCw,
  Table as TableIcon,
  Trash2,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from '@/common/components/ui/context-menu'
import { CountBadge } from '@/common/components/ui/count-badge'
import { toast } from '@/common/components/ui/sonner'
import { cn } from '@/utils/cn'
import type { RuntimeColumnSchema, RuntimeSchemaTable } from '../types/runtime.types'
import { generateSqlScript } from '../utils/runtime-sql.utils'
import { RuntimeConfirmTableDialog } from './RuntimeConfirmTableDialog'

export interface RuntimeDatabaseTreeProps {
  projectId: string
  canManage: boolean
  schemaTables: RuntimeSchemaTable[]
  onOpenQueryTool: (options: { sql: string; autoRun?: boolean }) => void
  onEditTableData: (tableName: string) => void
  onRefresh: () => void
  onCreateBackup?: () => void
  onDropTable: (tableName: string) => Promise<void> | void
  onTruncateTable: (tableName: string) => Promise<void> | void
}

/**
 * Hierarchical database tree (runtime.db > Tables > Table > Columns)
 * with single-click expand/collapse, double-click query tool, and right-click context menus.
 */
export function RuntimeDatabaseTree({
  canManage,
  schemaTables,
  onOpenQueryTool,
  onEditTableData,
  onRefresh,
  onCreateBackup,
  onDropTable,
  onTruncateTable,
}: RuntimeDatabaseTreeProps) {
  const { t } = useTranslation()
  const [rootExpanded, setRootExpanded] = useState(true)
  const [tablesGroupExpanded, setTablesGroupExpanded] = useState(true)
  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({})
  const [selectedNode, setSelectedNode] = useState<string | null>('root')

  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean
    tableName: string
    action: 'drop' | 'truncate'
  }>({
    open: false,
    tableName: '',
    action: 'drop',
  })
  const [isPendingConfirm, setIsPendingConfirm] = useState(false)

  const toggleTableExpanded = (tableName: string) => {
    setExpandedTables((prev) => ({ ...prev, [tableName]: !prev[tableName] }))
  }

  const handleCopy = (text: string) => {
    navigator.clipboard.writeText(text)
    toast.success(t('runtime.database.menu.copied'))
  }

  const handleTableDoubleClick = (table: RuntimeSchemaTable) => {
    if (!canManage) return
    onOpenQueryTool({ sql: generateSqlScript('SELECT_100', { table }), autoRun: true })
  }

  const handleConfirmAction = async () => {
    setIsPendingConfirm(true)
    try {
      if (confirmDialog.action === 'drop') {
        await onDropTable(confirmDialog.tableName)
      } else {
        await onTruncateTable(confirmDialog.tableName)
      }
      setConfirmDialog((prev) => ({ ...prev, open: false }))
    } catch {
      // Error handled by parent
    } finally {
      setIsPendingConfirm(false)
    }
  }

  return (
    <div className="rounded-lg border border-border/70 bg-card/60 p-1.5 font-sans text-xs select-none">
      {/* Root Node: runtime.db */}
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            onClick={() => {
              setSelectedNode('root')
              setRootExpanded((prev) => !prev)
            }}
            className={cn(
              'flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 transition-colors hover:bg-muted/60',
              selectedNode === 'root' && 'bg-accent/70 text-accent-foreground font-medium',
            )}
          >
            {rootExpanded ? (
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
            )}
            <Database className="size-3.5 shrink-0 text-primary" />
            <span className="font-mono text-xs">runtime.db</span>
          </div>
        </ContextMenuTrigger>
        {canManage && (
          <ContextMenuContent className="w-52">
            <ContextMenuItem onClick={() => onOpenQueryTool({ sql: '' })}>
              <Play className="size-3.5 mr-2 text-primary" />
              {t('runtime.database.menu.openQueryTool')}
            </ContextMenuItem>
            <ContextMenuItem
              onClick={() =>
                onOpenQueryTool({
                  sql: `CREATE TABLE "new_table" (\n  "id" INTEGER PRIMARY KEY AUTOINCREMENT,\n  "created_at" TEXT NOT NULL DEFAULT (datetime('now'))\n);`,
                })
              }
            >
              <Plus className="size-3.5 mr-2" />
              {t('runtime.database.menu.createTable')}
            </ContextMenuItem>
            <ContextMenuItem onClick={onRefresh}>
              <RotateCw className="size-3.5 mr-2" />
              {t('runtime.database.menu.refresh')}
            </ContextMenuItem>
            {onCreateBackup && (
              <ContextMenuItem onClick={onCreateBackup}>
                <Archive className="size-3.5 mr-2" />
                {t('runtime.database.menu.createBackup')}
              </ContextMenuItem>
            )}
          </ContextMenuContent>
        )}
      </ContextMenu>

      {/* Children under runtime.db */}
      {rootExpanded && (
        <div className="ml-4 border-l border-border/50 pl-1 pt-0.5 space-y-0.5">
          {/* Tables Group Node */}
          <ContextMenu>
            <ContextMenuTrigger asChild>
              <div
                onClick={() => {
                  setSelectedNode('tables-group')
                  setTablesGroupExpanded((prev) => !prev)
                }}
                className={cn(
                  'flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:bg-muted/60',
                  selectedNode === 'tables-group' && 'bg-accent/70 text-accent-foreground font-medium',
                )}
              >
                {tablesGroupExpanded ? (
                  <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
                ) : (
                  <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
                )}
                {tablesGroupExpanded ? (
                  <FolderOpen className="size-3.5 shrink-0 text-warning" />
                ) : (
                  <Folder className="size-3.5 shrink-0 text-warning" />
                )}
                <span className="font-medium text-xs">
                  {t('runtime.database.tree.tables', { count: schemaTables.length })}
                </span>
              </div>
            </ContextMenuTrigger>
            {canManage && (
              <ContextMenuContent className="w-52">
                <ContextMenuItem onClick={() => onOpenQueryTool({ sql: '' })}>
                  <Play className="size-3.5 mr-2 text-primary" />
                  {t('runtime.database.menu.openQueryTool')}
                </ContextMenuItem>
                <ContextMenuItem
                  onClick={() =>
                    onOpenQueryTool({
                      sql: `CREATE TABLE "new_table" (\n  "id" INTEGER PRIMARY KEY AUTOINCREMENT,\n  "created_at" TEXT NOT NULL DEFAULT (datetime('now'))\n);`,
                    })
                  }
                >
                  <Plus className="size-3.5 mr-2" />
                  {t('runtime.database.menu.createTable')}
                </ContextMenuItem>
                <ContextMenuItem onClick={onRefresh}>
                  <RotateCw className="size-3.5 mr-2" />
                  {t('runtime.database.menu.refresh')}
                </ContextMenuItem>
              </ContextMenuContent>
            )}
          </ContextMenu>

          {/* Table List under Tables Group */}
          {tablesGroupExpanded && (
            <div className="ml-4 border-l border-border/40 pl-1 space-y-0.5">
              {schemaTables.length === 0 ? (
                <div className="px-2 py-1.5 text-2xs italic text-muted-foreground">
                  {t('runtime.database.noTablesYet')}
                </div>
              ) : (
                schemaTables.map((table) => {
                  const isTableOpen = Boolean(expandedTables[table.name])
                  const isSelected = selectedNode === `table:${table.name}`
                  const cols = table.columns ?? []

                  return (
                    <div key={table.name} className="space-y-0.5">
                      <ContextMenu>
                        <ContextMenuTrigger asChild>
                          <div
                            onClick={() => {
                              setSelectedNode(`table:${table.name}`)
                              toggleTableExpanded(table.name)
                            }}
                            onDoubleClick={() => handleTableDoubleClick(table)}
                            className={cn(
                              'group flex cursor-pointer items-center justify-between rounded-md px-2 py-1 transition-colors hover:bg-muted/60',
                              isSelected && 'bg-accent/70 text-accent-foreground font-medium',
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-1.5 font-mono text-xs">
                              {cols.length > 0 ? (
                                isTableOpen ? (
                                  <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
                                ) : (
                                  <ChevronRight className="size-3 shrink-0 text-muted-foreground" />
                                )
                              ) : (
                                <span className="size-3 shrink-0" />
                              )}
                              <TableIcon className="size-3.5 shrink-0 text-muted-foreground" />
                              <span className="truncate">{table.name}</span>
                            </div>
                            <CountBadge
                              value={t('runtime.database.rowCount', { count: table.rowCount })}
                              className="ml-2 shrink-0"
                            />
                          </div>
                        </ContextMenuTrigger>

                        {canManage && (
                          <ContextMenuContent className="w-56">
                            <ContextMenuItem
                              onClick={() =>
                                onOpenQueryTool({ sql: generateSqlScript('SELECT_100', { table }), autoRun: true })
                              }
                            >
                              <Play className="size-3.5 mr-2 text-primary" />
                              {t('runtime.database.menu.viewFirst100')}
                            </ContextMenuItem>
                            <ContextMenuItem
                              onClick={() =>
                                onOpenQueryTool({ sql: generateSqlScript('SELECT', { table }), autoRun: true })
                              }
                            >
                              <Play className="size-3.5 mr-2 text-primary" />
                              {t('runtime.database.menu.viewAll')}
                            </ContextMenuItem>
                            <ContextMenuItem
                              onClick={() =>
                                onOpenQueryTool({ sql: generateSqlScript('COUNT', { table }), autoRun: true })
                              }
                            >
                              <FileCode className="size-3.5 mr-2" />
                              {t('runtime.database.menu.countRows')}
                            </ContextMenuItem>

                            <ContextMenuSub>
                              <ContextMenuSubTrigger>
                                <FileCode className="size-3.5 mr-2" />
                                {t('runtime.database.menu.scripts')}
                              </ContextMenuSubTrigger>
                              <ContextMenuSubContent className="w-48">
                                <ContextMenuItem
                                  onClick={() =>
                                    onOpenQueryTool({ sql: generateSqlScript('SELECT', { table }), autoRun: false })
                                  }
                                >
                                  {t('runtime.database.menu.scriptSelect')}
                                </ContextMenuItem>
                                <ContextMenuItem
                                  onClick={() =>
                                    onOpenQueryTool({ sql: generateSqlScript('INSERT', { table }), autoRun: false })
                                  }
                                >
                                  {t('runtime.database.menu.scriptInsert')}
                                </ContextMenuItem>
                                <ContextMenuItem
                                  onClick={() =>
                                    onOpenQueryTool({ sql: generateSqlScript('UPDATE', { table }), autoRun: false })
                                  }
                                >
                                  {t('runtime.database.menu.scriptUpdate')}
                                </ContextMenuItem>
                                <ContextMenuItem
                                  onClick={() =>
                                    onOpenQueryTool({ sql: generateSqlScript('DELETE', { table }), autoRun: false })
                                  }
                                >
                                  {t('runtime.database.menu.scriptDelete')}
                                </ContextMenuItem>
                                <ContextMenuSeparator />
                                <ContextMenuItem
                                  onClick={() =>
                                    onOpenQueryTool({
                                      sql: generateSqlScript('CREATE_TABLE', { table }),
                                      autoRun: false,
                                    })
                                  }
                                >
                                  {t('runtime.database.menu.scriptCreateTable')}
                                </ContextMenuItem>
                              </ContextMenuSubContent>
                            </ContextMenuSub>

                            <ContextMenuSeparator />

                            <ContextMenuItem onClick={() => onEditTableData(table.name)}>
                              <Pencil className="size-3.5 mr-2" />
                              {t('runtime.database.menu.editData')}
                            </ContextMenuItem>
                            <ContextMenuItem
                              onClick={() =>
                                onOpenQueryTool({ sql: generateSqlScript('ADD_COLUMN', { table }), autoRun: false })
                              }
                            >
                              <Plus className="size-3.5 mr-2" />
                              {t('runtime.database.menu.addColumn')}
                            </ContextMenuItem>
                            <ContextMenuItem
                              onClick={() =>
                                onOpenQueryTool({ sql: generateSqlScript('RENAME_TABLE', { table }), autoRun: false })
                              }
                            >
                              <Pencil className="size-3.5 mr-2" />
                              {t('runtime.database.menu.renameTable')}
                            </ContextMenuItem>
                            <ContextMenuItem onClick={() => handleCopy(table.name)}>
                              <Copy className="size-3.5 mr-2" />
                              {t('runtime.database.menu.copyName')}
                            </ContextMenuItem>
                            <ContextMenuItem onClick={onRefresh}>
                              <RotateCw className="size-3.5 mr-2" />
                              {t('runtime.database.menu.refresh')}
                            </ContextMenuItem>

                            <ContextMenuSeparator />

                            <ContextMenuItem
                              onClick={() =>
                                setConfirmDialog({ open: true, tableName: table.name, action: 'truncate' })
                              }
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 className="size-3.5 mr-2" />
                              {t('runtime.database.menu.truncateTable')}
                            </ContextMenuItem>
                            <ContextMenuItem
                              onClick={() => setConfirmDialog({ open: true, tableName: table.name, action: 'drop' })}
                              className="text-destructive focus:text-destructive"
                            >
                              <Trash2 className="size-3.5 mr-2" />
                              {t('runtime.database.menu.deleteTable')}
                            </ContextMenuItem>
                          </ContextMenuContent>
                        )}
                      </ContextMenu>

                      {/* Columns under table */}
                      {isTableOpen && cols.length > 0 && (
                        <div className="ml-5 border-l border-border/30 pl-1 space-y-0.5">
                          {cols.map((col) => (
                            <ColumnNode
                              key={col.name}
                              table={table}
                              column={col}
                              canManage={canManage}
                              isSelected={selectedNode === `col:${table.name}.${col.name}`}
                              onSelect={() => setSelectedNode(`col:${table.name}.${col.name}`)}
                              onCopy={handleCopy}
                              onOpenQueryTool={onOpenQueryTool}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* Confirmation Dialog for Drop Table & Truncate Data */}
      <RuntimeConfirmTableDialog
        open={confirmDialog.open}
        onClose={() => setConfirmDialog((prev) => ({ ...prev, open: false }))}
        tableName={confirmDialog.tableName}
        action={confirmDialog.action}
        onConfirm={handleConfirmAction}
        isPending={isPendingConfirm}
      />
    </div>
  )
}

interface ColumnNodeProps {
  table: RuntimeSchemaTable
  column: RuntimeColumnSchema
  canManage: boolean
  isSelected: boolean
  onSelect: () => void
  onCopy: (text: string) => void
  onOpenQueryTool: (options: { sql: string; autoRun?: boolean }) => void
}

function ColumnNode({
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
    <ContextMenu>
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
            <span className="truncate">{column.name}</span>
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
