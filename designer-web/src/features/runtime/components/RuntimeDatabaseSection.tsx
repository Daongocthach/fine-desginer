import { useState } from 'react'
import { Database, Download, Play, Plus, Trash2 } from 'lucide-react'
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
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { toast } from '@/common/components/ui/sonner'
import { saveBlob } from '@/features/projects/utils/release.utils'
import { formatBytes } from '@/features/system/utils'
import { getErrorMessage } from '@/services/api'
import { formatDateParts } from '@/utils/date.utils'
import {
  useCreateRuntimeBackup,
  useDeleteRuntimeDatabase,
  useDropRuntimeTable,
  useExecuteRuntimeSql,
  useRuntimeDatabase,
  useRuntimeSchema,
} from '../hooks/useRuntimeAdmin'
import { downloadRuntimeBackup } from '../services/runtime.service'
import { quoteSqlIdentifier } from '../utils/runtime-sql.utils'
import { CreateRuntimeTableDialog } from './CreateRuntimeTableDialog'
import { RuntimeDatabaseTree } from './RuntimeDatabaseTree'
import { RuntimeQueryToolDialog } from './RuntimeQueryToolDialog'
import { RuntimeSectionHeader } from './RuntimeSectionHeader'
import { RuntimeTableDialog } from './RuntimeTableDialog'

export interface RuntimeDatabaseSectionProps {
  projectId: string
  canManage: boolean
}

/**
 * Project SQLite runtime database: status, database tree with pgAdmin-style
 * context menus, Query Tool, table creation/editing, and backup download/delete actions.
 */
export function RuntimeDatabaseSection({ projectId, canManage }: RuntimeDatabaseSectionProps) {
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

  if (dbQuery.isError) {
    return (
      <section className="space-y-2">
        <RuntimeSectionHeader title={t('runtime.database.sectionTitle')} />
        <p role="alert" className="text-sm text-destructive">
          {getErrorMessage(dbQuery.error, t('runtime.database.loadError'))}
        </p>
      </section>
    )
  }

  if (!db) {
    return (
      <section className="space-y-2">
        <RuntimeSectionHeader title={t('runtime.database.sectionTitle')} />
        <p role="status" className="text-sm text-muted-foreground">
          {t('runtime.database.loading')}
        </p>
      </section>
    )
  }

  const schemaTables =
    schemaQuery.data?.tables ??
    db.tables.map((t) => ({
      name: t.name,
      rowCount: t.rowCount,
      columns: [],
    }))

  return (
    <section className="space-y-4">
      <RuntimeSectionHeader title={t('runtime.database.sectionTitle')} />

      {!db.exists ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border/80 bg-muted/20 p-6 text-center text-muted-foreground">
          <Database className="mb-2 h-7 w-7 text-muted-foreground/60" />
          <p className="text-xs font-medium text-foreground">{t('runtime.database.noTablesYet')}</p>
          <p className="mt-1 text-2xs text-muted-foreground">{t('runtime.database.noData')}</p>
          {canManage && (
            <div className="mt-3 flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 px-2.5 text-xs"
                onClick={() => setQueryToolState({ open: true, sql: '' })}
              >
                <Play className="h-3.5 w-3.5 text-primary" />
                <span>{t('runtime.database.menu.openQueryTool')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 gap-1 px-2.5 text-xs"
                onClick={() => setShowCreateTable(true)}
              >
                <Plus className="h-3.5 w-3.5" />
                {t('runtime.database.createTable')}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Database file info */}
          <div className="overflow-hidden rounded-lg border border-border/60">
            <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <Database className="h-4 w-4 shrink-0 text-primary" />
                <div className="min-w-0">
                  <span className="block truncate font-medium">{db.fileName}</span>
                  {db.createdAt && (
                    <time dateTime={db.createdAt} className="text-2xs text-muted-foreground tabular-nums">
                      {formatDateParts(db.createdAt, i18n.language).date}{' '}
                      {formatDateParts(db.createdAt, i18n.language).time}
                    </time>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-2xs tabular-nums text-muted-foreground">
                <span>{formatBytes(db.sizeBytes)}</span>
                <SimpleTooltip content={t('runtime.database.download')}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-foreground hover:bg-accent hover:text-accent-foreground"
                    onClick={handleDownload}
                    disabled={isDownloading}
                    aria-label={t('runtime.database.download')}
                  >
                    <Download className="h-3.5 w-3.5" />
                  </Button>
                </SimpleTooltip>
                {canManage && (
                  <SimpleTooltip content={t('runtime.database.deleteDatabase')}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="ml-1 h-6 w-6 text-muted-foreground hover:text-destructive"
                      onClick={() => setConfirmDeleteDatabase(true)}
                      aria-label={t('runtime.database.deleteDatabase')}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </SimpleTooltip>
                )}
              </div>
            </div>
          </div>

          {/* Tables Section with Tree */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t('runtime.database.tablesTitle')}
              </h4>
              {canManage && (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-6 gap-1 px-2 text-2xs"
                    onClick={() => setQueryToolState({ open: true, sql: '' })}
                  >
                    <Play className="h-3 w-3 text-primary" />
                    <span>{t('runtime.database.menu.openQueryTool')}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-6 gap-1 px-2 text-2xs"
                    onClick={() => setShowCreateTable(true)}
                  >
                    <Plus className="h-3 w-3" />
                    {t('runtime.database.createTable')}
                  </Button>
                </div>
              )}
            </div>

            <RuntimeDatabaseTree
              projectId={projectId}
              canManage={canManage}
              schemaTables={schemaTables}
              onOpenQueryTool={(opts) => setQueryToolState({ open: true, ...opts })}
              onEditTableData={(tableName) => setBrowsingTable(tableName)}
              onRefresh={() => {
                schemaQuery.refetch()
                dbQuery.refetch()
              }}
              onCreateBackup={handleDownload}
              onDropTable={handleDropTable}
              onTruncateTable={handleTruncateTable}
            />
          </div>
        </div>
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
            <AlertDialogDescription>
              {t('runtime.database.deleteDatabaseConfirmDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDeleteDatabase}
            >
              {t('common.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
