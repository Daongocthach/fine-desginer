import { useState } from 'react'
import { Database, Download, HardDrive, Table as TableIcon, Trash2 } from 'lucide-react'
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
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { toast } from '@/common/components/ui/sonner'
import { saveBlob } from '@/features/projects/utils/release.utils'
import { formatBytes } from '@/features/system/utils'
import { getErrorMessage } from '@/services/api'
import { formatDateParts } from '@/utils/date.utils'
import {
  useCreateRuntimeBackup,
  useDeleteRuntimeBackup,
  useRuntimeDatabase,
} from '../hooks/useRuntimeAdmin'
import { downloadRuntimeBackup } from '../services/runtime.service'
import type { RuntimeBackupInfo } from '../types/runtime.types'
import { RuntimeSectionHeader } from './RuntimeSectionHeader'
import { RuntimeTableDialog } from './RuntimeTableDialog'

/** Tables the server lets admins browse (refresh_tokens is listed with its count only). */
const BROWSABLE_TABLES = new Set(['users', 'auth_events'])

export interface RuntimeDatabaseSectionProps {
  projectId: string
  canManage: boolean
}

/**
 * Project SQLite runtime database: status, tables with row counts (read-only browse),
 * and backups with download and delete actions.
 */
export function RuntimeDatabaseSection({ projectId, canManage }: RuntimeDatabaseSectionProps) {
  const { t, i18n } = useTranslation()
  const dbQuery = useRuntimeDatabase(projectId)
  const createBackup = useCreateRuntimeBackup(projectId)
  const deleteBackup = useDeleteRuntimeBackup(projectId)

  const [browsingTable, setBrowsingTable] = useState<string | null>(null)
  const [deletingBackup, setDeletingBackup] = useState<RuntimeBackupInfo | null>(null)
  const [isDownloading, setIsDownloading] = useState<string | null>(null)

  const db = dbQuery.data

  const handleBackup = () => {
    createBackup.mutate(undefined, {
      onSuccess: (backup) =>
        toast.success(t('runtime.database.backupCreated', { name: backup.fileName })),
      onError: (error) =>
        toast.error(getErrorMessage(error, t('runtime.database.backupFailed'))),
    })
  }

  const handleDownload = async (backup: RuntimeBackupInfo) => {
    try {
      setIsDownloading(backup.fileName)
      const blob = await downloadRuntimeBackup(projectId, backup.fileName)
      saveBlob(blob, backup.fileName)
    } catch (error) {
      toast.error(getErrorMessage(error, t('runtime.database.downloadFailed')))
    } finally {
      setIsDownloading(null)
    }
  }

  const handleDelete = () => {
    if (!deletingBackup) return
    const target = deletingBackup
    deleteBackup.mutate(target.fileName, {
      onSuccess: () => {
        toast.success(t('runtime.database.backupDeleted', { name: target.fileName }))
        setDeletingBackup(null)
      },
      onError: (error) => {
        toast.error(getErrorMessage(error, t('runtime.database.deleteFailed')))
      },
    })
  }

  if (dbQuery.isError) {
    return (
      <section className="space-y-2">
        <RuntimeSectionHeader title={t('runtime.database.sectionTitle')} />
        <p role="alert" className="text-sm text-destructive">
          {getErrorMessage(dbQuery.error, t('runtime.access.loadError'))}
        </p>
      </section>
    )
  }

  if (!db) {
    return (
      <section className="space-y-2">
        <RuntimeSectionHeader title={t('runtime.database.sectionTitle')} />
        <p role="status" className="text-sm text-muted-foreground">
          {t('runtime.access.loading')}
        </p>
      </section>
    )
  }

  return (
    <section className="space-y-3">
      <RuntimeSectionHeader
        title={t('runtime.database.sectionTitle')}
        badge={
          db.exists ? (
            <Badge variant="outline" className="h-5 px-1.5 text-2xs font-normal">
              v{db.schemaVersion}
            </Badge>
          ) : undefined
        }
      />

      {!db.exists ? (
        <div className="rounded-md border border-border/60 bg-muted/40 p-2.5 text-xs text-muted-foreground">
          {t('runtime.database.noData')}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-md border border-border/60 bg-muted/30 px-2.5 py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Database className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="font-medium truncate">{db.fileName}</span>
            </div>
            <div className="flex items-center gap-1.5 text-muted-foreground text-2xs tabular-nums">
              <span>{formatBytes(db.sizeBytes)}</span>
              {db.walSizeBytes > 0 && <span>{t('runtime.database.walSize', { size: formatBytes(db.walSizeBytes) })}</span>}
            </div>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t('runtime.database.tablesTitle')}
            </h4>
            {db.tables.length === 0 ? (
              <p className="text-2xs text-muted-foreground">{t('runtime.database.noTables')}</p>
            ) : (
              <div className="space-y-1">
                {db.tables.map((table) =>
                  canManage && BROWSABLE_TABLES.has(table.name) ? (
                    <Button
                      key={table.name}
                      type="button"
                      variant="ghost"
                      onClick={() => setBrowsingTable(table.name)}
                      className="h-auto w-full justify-between rounded border border-transparent px-2 py-1 text-left text-xs font-normal hover:border-border hover:bg-muted/50"
                    >
                      <span className="flex items-center gap-1.5 font-mono text-xs">
                        <TableIcon className="h-3.5 w-3.5 text-muted-foreground" />
                        {table.name}
                      </span>
                      <Badge variant="secondary" className="h-4 px-1 text-2xs font-normal tabular-nums">
                        {t('runtime.database.rowCount', { count: table.rowCount })}
                      </Badge>
                    </Button>
                  ) : (
                    <div
                      key={table.name}
                      className="flex items-center justify-between px-2 py-1 text-xs text-muted-foreground"
                    >
                      <span className="flex items-center gap-1.5 font-mono">
                        <TableIcon className="h-3.5 w-3.5" />
                        {table.name}
                      </span>
                      <span className="text-2xs tabular-nums">
                        {t('runtime.database.rowCount', { count: table.rowCount })}
                      </span>
                    </div>
                  ),
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <h4 className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t('runtime.database.backupsTitle')}
              </h4>
              {canManage && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-6 px-2 text-2xs"
                  disabled={createBackup.isPending}
                  onClick={handleBackup}
                >
                  <HardDrive className="mr-1 h-3 w-3" />
                  {createBackup.isPending ? t('runtime.database.backingUp') : t('runtime.database.backupNow')}
                </Button>
              )}
            </div>

            {db.backups.length === 0 ? (
              <p className="text-2xs text-muted-foreground">{t('runtime.database.noBackups')}</p>
            ) : (
              <div className="space-y-1">
                {db.backups.map((backup) => {
                  const { date, time } = formatDateParts(backup.createdAt, i18n.language)
                  return (
                    <div
                      key={backup.fileName}
                      className="flex items-center justify-between rounded border border-border/40 bg-card/60 px-2 py-1 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-2xs truncate">{backup.fileName}</div>
                        <div className="text-2xs text-muted-foreground tabular-nums">
                          {date} {time} · {formatBytes(backup.sizeBytes)}
                        </div>
                      </div>
                      {canManage && (
                        <div className="flex items-center gap-1 shrink-0">
                          <SimpleTooltip content={t('runtime.database.download')}>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 text-muted-foreground hover:text-foreground"
                              disabled={isDownloading === backup.fileName}
                              onClick={() => handleDownload(backup)}
                              aria-label={t('runtime.database.download')}
                            >
                              <Download className="h-3.5 w-3.5" />
                            </Button>
                          </SimpleTooltip>
                          <SimpleTooltip content={t('runtime.database.delete')}>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 text-muted-foreground hover:text-destructive"
                              onClick={() => setDeletingBackup(backup)}
                              aria-label={t('runtime.database.delete')}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </SimpleTooltip>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {browsingTable && (
        <RuntimeTableDialog
          key={browsingTable}
          projectId={projectId}
          tableName={browsingTable}
          onClose={() => setBrowsingTable(null)}
        />
      )}

      <AlertDialog open={Boolean(deletingBackup)} onOpenChange={(open) => !open && setDeletingBackup(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('runtime.database.deleteConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('runtime.database.deleteConfirmDescription', { name: deletingBackup?.fileName ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteBackup.isPending}
            >
              {t('runtime.database.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
