import { useState } from 'react'
import { ChevronDown, ChevronRight, Copy, FileCode, Pencil, Play, Plus, RotateCw, Trash2 } from 'lucide-react'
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
import type { RuntimeSchemaTable } from '../types/runtime.types'
import { generateSqlScript } from '../utils/runtime-sql.utils'
import { ColumnNode } from './RuntimeDatabaseColumnNode'
import { RuntimeConfirmTableDialog } from './RuntimeConfirmTableDialog'
import { copyText } from '@/features/settings/utils/clipboard'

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
  onDropTable,
  onTruncateTable,
}: RuntimeDatabaseTreeProps) {
  const { t } = useTranslation()
  const [tablesGroupExpanded, setTablesGroupExpanded] = useState(true)
  const [expandedTables, setExpandedTables] = useState<Record<string, boolean>>({})
  const [selectedNode, setSelectedNode] = useState<string | null>(null)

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

  const handleCopy = async (text: string) => {
    if (await copyText(text)) toast.success(t('runtime.database.menu.copied'))
    else toast.error(t('variables.copyFailed'))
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
    <div className="font-sans text-xs select-none">
      {/* Tables Group Node */}
      <ContextMenu modal={false}>
        <ContextMenuTrigger asChild>
          <div
            onClick={() => {
              setSelectedNode('tables-group')
              setTablesGroupExpanded((prev) => !prev)
            }}
            className={cn(
              'flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-2 transition-colors hover:bg-accent/60',
              selectedNode === 'tables-group' && 'bg-accent/60 font-medium',
            )}
          >
            {tablesGroupExpanded ? (
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
            ) : (
              <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
            )}
            <span className="text-sm font-semibold text-foreground">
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
        <div className="ml-[15px] border-l border-border/50 pl-1 space-y-0.5">
          {schemaTables.length === 0 ? (
            <div className="px-2 py-1.5 text-2xs italic text-muted-foreground">{t('runtime.database.noTablesYet')}</div>
          ) : (
            schemaTables.map((table) => {
              const isTableOpen = Boolean(expandedTables[table.name])
              const isSelected = selectedNode === `table:${table.name}`
              const cols = table.columns ?? []

              return (
                <div key={table.name} className="space-y-0.5">
                  <ContextMenu modal={false}>
                    <ContextMenuTrigger asChild>
                      <div
                        onClick={() => {
                          setSelectedNode(`table:${table.name}`)
                          toggleTableExpanded(table.name)
                        }}
                        onDoubleClick={() => handleTableDoubleClick(table)}
                        className={cn(
                          'group flex min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-accent/60',
                          isSelected && 'bg-accent/60 font-medium',
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-1.5 text-xs font-medium">
                          {cols.length > 0 ? (
                            isTableOpen ? (
                              <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
                            ) : (
                              <ChevronRight className="size-3 shrink-0 text-muted-foreground" />
                            )
                          ) : (
                            <span className="size-3 shrink-0" />
                          )}
                          <span className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">{table.name}</span>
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
                          onClick={() => onOpenQueryTool({ sql: generateSqlScript('COUNT', { table }), autoRun: true })}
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
                          onClick={() => setConfirmDialog({ open: true, tableName: table.name, action: 'truncate' })}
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
