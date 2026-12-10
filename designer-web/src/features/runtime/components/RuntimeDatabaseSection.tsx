import { useState, type ReactNode } from 'react'
import { Database, Download, RotateCw, SquareTerminal, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import { SidebarAddButton, SidebarPanelTitle, SidebarRowAvatar } from '@/common/components/ui/sidebar-panel'
import { sidebarRowClass } from '@/common/components/ui/sidebar-panel.styles'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { toast } from '@/common/components/ui/sonner'
import { saveBlob } from '@/features/projects/utils/release.utils'
import { formatBytes } from '@/features/system/utils'
import { getErrorMessage } from '@/services/api'
import { formatDateParts } from '@/utils/date.utils'
import { cn } from '@/utils/cn'
import {
  useCreateRuntimeBackup,
  useDeleteRuntimeDatabase,
  useDropRuntimeTable,
  useExecuteRuntimeSql,
  useRuntimeDatabase,
  useRuntimeSchema,
} from '../hooks/useRuntimeAdmin'
import { downloadRuntimeBackup } from '../services/runtime.service'
import { generateSqlScript, quoteSqlIdentifier } from '../utils/runtime-sql.utils'
import { CreateRuntimeTableDialog } from './CreateRuntimeTableDialog'
import { RuntimeDatabaseTree } from './RuntimeDatabaseTree'
import { RuntimeQueryToolDialog } from './RuntimeQueryToolDialog'
import { RuntimeTableDialog } from './RuntimeTableDialog'

export interface RuntimeDatabaseSectionProps {
  projectId: string
  canManage: boolean
  /** Panel title shown in the header with the database actions. */
  title: string
  /** Shown above the database (e.g. the read-only note). */
  notice?: ReactNode
}

/**
 * Project SQLite runtime database: status, database tree with pgAdmin-style
 * context menus, Query Tool, table creation/editing, and backup download/delete actions.
 */
export function RuntimeDatabaseSection({ projectId, canManage, title, notice }: RuntimeDatabaseSectionProps) {
  const { t, i18n } = useTranslation()
  const dbQuery = useRuntimeDatabase(projectId)
  const schemaQuery = useRuntimeSchema(projectId)
  const createBackup = useCreateRuntimeBackup(projectId)
  const deleteDatabase = useDeleteRuntimeDatabase(projectId)
  const dropTable = useDropRuntimeTable(projectId)
  const executeSql = useExecuteRuntimeSql(projectId)

  const [confirmDeleteDatabase, setConfirmDeleteDatabase] = useState(false)
  const [browsingTable, setBrowsingTable] = useState<string | null>(null)
  const [showCreateTable, setShowCreateTable] = useState(false)
  const [isDownloading, setIsDownloading] = useState(false)

  const [queryToolState, setQueryToolState] = useState<{
    open: boolean
    sql: string
    autoRun?: boolean
  }>({
    open: false,
    sql: '',
    autoRun: false,
  })

  const db = dbQuery.data

  const handleDownload = async () => {
    try {
      setIsDownloading(true)
      const backup = await createBackup.mutateAsync()
      const blob = await downloadRuntimeBackup(projectId, backup.fileName)
      saveBlob(blob, db?.fileName ?? backup.fileName)
    } catch (error) {
      toast.error(getErrorMessage(error, t('runtime.database.downloadFailed')))
    } finally {
      setIsDownloading(false)
    }
  }

  const handleDeleteDatabase = () =>
    deleteDatabase.mutate(undefined, {
      onSuccess: () => {
        toast.success(t('runtime.database.databaseDeleted'))
        setConfirmDeleteDatabase(false)
      },
      onError: (error) => toast.error(getErrorMessage(error, t('runtime.database.deleteDatabaseFailed'))),
    })

  const handleDropTable = async (tableName: string) => {
    try {
      await dropTable.mutateAsync(tableName)
      toast.success(t('runtime.database.tableDeleted', { name: tableName }))
      if (browsingTable === tableName) setBrowsingTable(null)
    } catch (err) {
      toast.error(getErrorMessage(err, t('runtime.database.tableDeleteFailed')))
      throw err
    }
  }

  const handleTruncateTable = async (tableName: string) => {
    try {
      await executeSql.mutateAsync({ sql: `DELETE FROM ${quoteSqlIdentifier(tableName)};` })
      toast.success(t('runtime.database.tableTruncated', { name: tableName }))
    } catch (err) {
      toast.error(getErrorMessage(err, t('runtime.database.executeFailed')))
      throw err
    }
  }

  const refresh = () => {
    void schemaQuery.refetch()
    void dbQuery.refetch()
  }
  const openQueryTool = () => setQueryToolState({ open: true, sql: '' })

  const header = (
    <header className="flex min-h-13 shrink-0 items-center gap-1 border-b border-border px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <SidebarPanelTitle>{title}</SidebarPanelTitle>
      </div>
      {canManage && db && (
        <>
          <SimpleTooltip content={t('runtime.database.menu.openQueryTool')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground hover:text-foreground"
              aria-label={t('runtime.database.menu.openQueryTool')}
              onClick={openQueryTool}
            >
              <SquareTerminal className="size-4" aria-hidden="true" />
            </Button>
          </SimpleTooltip>
          <SidebarAddButton label={t('runtime.database.createTable')} onClick={() => setShowCreateTable(true)} />
        </>
      )}
      <SimpleTooltip content={t('runtime.database.menu.refresh')}>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="text-muted-foreground hover:text-foreground"
          aria-label={t('runtime.database.menu.refresh')}
          onClick={refresh}
        >
          <RotateCw className="size-3.5" aria-hidden="true" />
        </Button>
      </SimpleTooltip>
    </header>
  )

  const shell = (body: ReactNode) => (
    <section className="flex h-full min-h-0 flex-col" aria-label={title}>
      {header}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
        {notice}
        {body}
      </div>
    </section>
  )

  if (dbQuery.isError) {
    return shell(
      <p role="alert" className="px-2 text-sm text-destructive">
        {getErrorMessage(dbQuery.error, t('runtime.database.loadError'))}
      </p>,
    )
  }

  if (!db) {
    return shell(
      <p role="status" className="px-2 text-sm text-muted-foreground">
        {t('runtime.database.loading')}
      </p>,
    )
  }

  const schemaTables =
    schemaQuery.data?.tables ??
    db.tables.map((t) => ({
      name: t.name,
      rowCount: t.rowCount,
      columns: [],
    }))
  const created = db.createdAt ? formatDateParts(db.createdAt, i18n.language) : undefined

  return shell(
    <>
      {!db.exists ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border/80 bg-muted/20 p-6 text-center text-muted-foreground">
          <Database className="mb-2 h-7 w-7 text-muted-foreground/60" />
          <p className="text-xs font-medium text-foreground">{t('runtime.database.noTablesYet')}</p>
          <p className="mt-1 text-2xs text-muted-foreground">{t('runtime.database.noData')}</p>
        </div>
      ) : (
        <>
          {/* Database file: one two-line row, click to open SQL editor, actions on hover */}
          <div
            onClick={
              canManage
                ? () => {
                    const firstTable = schemaTables[0]
                    setQueryToolState({
                      open: true,
                      sql: firstTable ? generateSqlScript('SELECT_100', { table: firstTable }) : '',
                      autoRun: Boolean(firstTable),
                    })
                  }
                : undefined
            }
            onKeyDown={
              canManage
                ? (event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      const firstTable = schemaTables[0]
                      setQueryToolState({
                        open: true,
                        sql: firstTable ? generateSqlScript('SELECT_100', { table: firstTable }) : '',
                        autoRun: Boolean(firstTable),
                      })
                    }
                  }
                : undefined
            }
            role={canManage ? 'button' : undefined}
            tabIndex={canManage ? 0 : undefined}
            className={cn(
              'group flex items-center gap-2.5 px-2 py-2',
              canManage && 'cursor-pointer',
              sidebarRowClass(false),
            )}
          >
            <SidebarRowAvatar>
              <Database aria-hidden="true" />
            </SidebarRowAvatar>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">{db.fileName}</p>
              <p className="truncate text-xs text-muted-foreground tabular-nums">
                {formatBytes(db.sizeBytes)}
                {created && (
                  <>
                    {' · '}
                    <SimpleTooltip content={`${created.date} ${created.time}`}>
                      <time dateTime={db.createdAt ?? undefined}>{created.date}</time>
                    </SimpleTooltip>
                  </>
                )}
              </p>
            </div>
            <div className="flex shrink-0 items-center opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
              <SimpleTooltip content={t('runtime.database.download')}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="text-muted-foreground hover:text-foreground"
                  onClick={(event) => {
                    event.stopPropagation()
                    void handleDownload()
                  }}
                  disabled={isDownloading}
                  aria-label={t('runtime.database.download')}
                >
                  <Download className="size-3.5" />
                </Button>
              </SimpleTooltip>
              {canManage && (
                <SimpleTooltip content={t('runtime.database.deleteDatabase')}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    onClick={(event) => {
                      event.stopPropagation()
                      setConfirmDeleteDatabase(true)
                    }}
                    aria-label={t('runtime.database.deleteDatabase')}
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </SimpleTooltip>
              )}
            </div>
          </div>

          <RuntimeDatabaseTree
            projectId={projectId}
            canManage={canManage}
            schemaTables={schemaTables}
            onOpenQueryTool={(opts) => setQueryToolState({ open: true, ...opts })}
            onEditTableData={(tableName) => setBrowsingTable(tableName)}
            onRefresh={refresh}
            onCreateBackup={handleDownload}
            onDropTable={handleDropTable}
            onTruncateTable={handleTruncateTable}
          />
        </>
      )}

      {/* Browsing table data dialog */}
      {browsingTable && (
        <RuntimeTableDialog
          key={browsingTable}
          projectId={projectId}
          tableName={browsingTable}
          canManage={canManage}
          onClose={() => setBrowsingTable(null)}
        />
      )}

      {/* Create table dialog */}
      {showCreateTable && (
        <CreateRuntimeTableDialog
          projectId={projectId}
          open={showCreateTable}
          onClose={() => setShowCreateTable(false)}
        />
      )}

      {/* Query Tool dialog */}
      {queryToolState.open && (
        <RuntimeQueryToolDialog
          projectId={projectId}
          open={queryToolState.open}
          onClose={() => setQueryToolState((prev) => ({ ...prev, open: false }))}
          initialSql={queryToolState.sql}
          autoRun={queryToolState.autoRun}
          schemaTables={schemaTables}
        />
      )}

      {/* Delete Database Confirmation */}
      <AlertDialog open={confirmDeleteDatabase} onOpenChange={setConfirmDeleteDatabase}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('runtime.database.deleteDatabaseConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('runtime.database.deleteDatabaseConfirmDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDeleteDatabase}
            >
              <Trash2 size={16} aria-hidden="true" />
              {t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>,
  )
}
