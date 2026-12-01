import { useState } from 'react'
import { Copy, FileCode, Pencil, Play, Plus, RotateCw, Table2, Trash2 } from 'lucide-react'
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
import { toast } from '@/common/components/ui/sonner'
import { cn } from '@/utils/cn'
import { GroupChevron, GroupCount, GroupName } from '@/features/designer/components/sidebar/SidebarGroupLabel'
import { TreeGuide } from '@/features/designer/components/sidebar/TreeGuide'
import type { RuntimeSchemaTable } from '../types/runtime.types'
import { generateSqlScript } from '../utils/runtime-sql.utils'
import { ColumnGrid, ColumnNode } from './RuntimeDatabaseColumnNode'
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
              'group/header flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2 transition-colors hover:bg-accent/40',
              selectedNode === 'tables-group' && 'bg-accent/40',
            )}
          >
            <GroupName>{t('runtime.database.tree.tables')}</GroupName>
            <GroupChevron collapsed={!tablesGroupExpanded} />
            <GroupCount value={schemaTables.length} />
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
        <div className="pl-[15px]">
          {schemaTables.length === 0 ? (
            <div className="group/row relative flex h-8 items-center pl-5">
              <TreeGuide isLast />
              <span className="pl-1.5 text-2xs italic text-muted-foreground">{t('runtime.database.noTablesYet')}</span>
            </div>
          ) : (
            schemaTables.map((table, index) => {
              const isTableOpen = Boolean(expandedTables[table.name])
              const cols = table.columns ?? []
              const isLast = index === schemaTables.length - 1

              return (
                <div key={table.name}>
                  <div className="group/row relative h-8 pl-5">
                    <TreeGuide isLast={isLast} />
                    <ContextMenu modal={false}>
                      <ContextMenuTrigger asChild>
                        <div
                          onClick={() => {
                            setSelectedNode(`table:${table.name}`)
                            toggleTableExpanded(table.name)
                          }}
                          onDoubleClick={() => handleTableDoubleClick(table)}
                          aria-expanded={cols.length > 0 ? isTableOpen : undefined}
                          className="flex h-full min-w-0 cursor-pointer items-center gap-1.5 pr-2 pl-1 text-xs"
                        >
                          <Table2
                            aria-hidden="true"
                            className={cn('size-3.5 shrink-0 text-muted-foreground', isTableOpen && 'text-primary')}
                          />
                          <span className="min-w-0 flex-1 truncate font-medium text-foreground">{table.name}</span>
                          <span className="shrink-0 font-mono text-2xs tabular-nums text-muted-foreground">
                            {t('runtime.database.rowCount', { count: table.rowCount })}
                          </span>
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
                  </div>

                  {/* Columns under table, as a grid */}
                  {isTableOpen && cols.length > 0 && (
                    <div className="relative py-1.5 pr-1 pl-5">
                      {!isLast && <span aria-hidden="true" className="absolute top-0 left-0 h-full w-px bg-border" />}
                      <ColumnGrid>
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
                      </ColumnGrid>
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
