import { useState } from 'react'
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react'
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
import { Dialog, DialogBar, DialogContent, DialogFooter } from '@/common/components/ui/dialog'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/common/components/ui/table'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { useDeleteRuntimeRow, useRuntimeTableData } from '../hooks/useRuntimeAdmin'
import { AddRuntimeColumnDialog } from './AddRuntimeColumnDialog'
import { RuntimeRowEditorDialog } from './RuntimeRowEditorDialog'

const PAGE_SIZE = 50

export interface RuntimeTableDialogProps {
  projectId: string
  tableName: string | null
  canManage?: boolean
  onClose: () => void
}

function formatCellValue(cell: unknown): React.ReactNode {
  if (cell === null || cell === undefined) {
    return <span className="italic text-muted-foreground">null</span>
  }
  if (typeof cell === 'boolean') {
    return cell ? 'true' : 'false'
  }
  if (typeof cell === 'object') {
    return JSON.stringify(cell)
  }
  return String(cell)
}

/** Modal dialog browsing and editing rows and columns of a runtime SQLite table (50 rows/page). */
export function RuntimeTableDialog({
  projectId,
  tableName,
  canManage = false,
  onClose,
}: RuntimeTableDialogProps) {
  const { t } = useTranslation()
  const [prevTable, setPrevTable] = useState(tableName)
  const [page, setPage] = useState(0)

  const [showAddColumn, setShowAddColumn] = useState(false)
  const [editingRow, setEditingRow] = useState<{ rowId: number | null; initialRow?: unknown[] } | null>(null)
  const [deletingRowId, setDeletingRowId] = useState<number | null>(null)

  const deleteRow = useDeleteRuntimeRow(projectId, tableName ?? '')

  if (tableName !== prevTable) {
    setPrevTable(tableName)
    setPage(0)
  }

  const { data, isPending, isError, error } = useRuntimeTableData(
    projectId,
    tableName ?? undefined,
    { offset: page * PAGE_SIZE, limit: PAGE_SIZE },
    Boolean(tableName),
  )

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE))
  const isEditable = data?.editable !== false && canManage

  const handleDeleteRow = () => {
    if (deletingRowId === null) return
    deleteRow.mutate(deletingRowId, {
      onSuccess: () => {
        toast.success(t('runtime.database.rowDeleted'))
        setDeletingRowId(null)
      },
      onError: (err) => {
        toast.error(getErrorMessage(err, t('runtime.database.rowDeleteFailed')))
      },
    })
  }

  return (
    <>
      <Dialog open={Boolean(tableName)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent
          showCloseButton={false}
          aria-describedby={undefined}
          className="flex h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-none flex-col gap-0 p-0"
        >
          <DialogBar
            title={t('runtime.database.tableDialogTitle', { name: tableName ?? '' })}
            onClose={onClose}
            actions={
              isEditable ? (
                <>
                  <Button type="button" variant="outline" size="sm" onClick={() => setShowAddColumn(true)}>
                    <Plus className="size-3.5" />
                    {t('runtime.database.addColumn')}
                  </Button>
                  <Button type="button" size="sm" onClick={() => setEditingRow({ rowId: null })}>
                    <Plus className="size-3.5" />
                    {t('runtime.database.addRow')}
                  </Button>
                </>
              ) : undefined
            }
          />

          {data?.editable === false && (
            <div className="flex h-12 shrink-0 items-center border-b border-border px-4">
              <Badge variant="outline" className="text-2xs font-normal text-muted-foreground">
                {t('runtime.database.readOnlyTable')}
              </Badge>
            </div>
          )}

          {isPending ? (
            <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border bg-card p-4">
              <p role="status" className="text-center text-sm text-muted-foreground">
                {t('runtime.database.loading')}
              </p>
            </div>
          ) : isError ? (
            <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border bg-card p-4">
              <p role="alert" className="text-center text-sm text-destructive">
                {getErrorMessage(error, t('runtime.database.loadError'))}
              </p>
            </div>
          ) : !data || data.rows.length === 0 ? (
            <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border bg-card p-4">
              <p className="text-center text-sm text-muted-foreground">
                {t('runtime.database.emptyTable')}
              </p>
            </div>
          ) : (
            <Table>
                <TableHeader className="bg-primary/10">
                  <TableRow>
                    {data.columns.map((col) => (
                      <TableHead key={col} className="whitespace-nowrap font-semibold">
                        {col}
                      </TableHead>
                    ))}
                    {isEditable && (
                      <TableHead className="w-16 text-right font-semibold">
                        {t('runtime.database.actions')}
                      </TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.rows.map((row, rIdx) => {
                    const rowId = data.rowIds?.[rIdx]
                    return (
                      <TableRow key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <TableCell key={cIdx} className="max-w-xs truncate text-xs">
                            {formatCellValue(cell)}
                          </TableCell>
                        ))}
                        {isEditable && (
                          <TableCell className="w-16 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <SimpleTooltip content={t('runtime.database.edit')}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6"
                                  onClick={() => setEditingRow({ rowId: rowId ?? null, initialRow: row })}
                                  aria-label={`${t('runtime.database.edit')} ${rIdx + 1}`}
                                >
                                  <Pencil className="h-3 w-3" />
                                </Button>
                              </SimpleTooltip>
                              <SimpleTooltip content={t('runtime.database.deleteRow')}>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  className="h-6 w-6 text-muted-foreground hover:text-destructive"
                                  onClick={() => {
                                    if (rowId !== null && rowId !== undefined) {
                                      setDeletingRowId(rowId)
                                    }
                                  }}
                                  disabled={rowId === null || rowId === undefined}
                                  aria-label={`${t('runtime.database.deleteRow')} ${rIdx + 1}`}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </SimpleTooltip>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}

          <DialogFooter className="flex h-12 shrink-0 items-center justify-between gap-2 border-t border-border px-4 pt-0 sm:justify-between">
            <span className="text-xs text-muted-foreground">
              {data ? t('runtime.database.totalRows', { count: data.total }) : ''}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {t('runtime.database.pageOf', { current: page + 1, total: totalPages })}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 0 || isPending}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                aria-label={t('runtime.database.previousPage')}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page + 1 >= totalPages || isPending}
                onClick={() => setPage((p) => p + 1)}
                aria-label={t('runtime.database.nextPage')}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {showAddColumn && tableName && (
        <AddRuntimeColumnDialog
          projectId={projectId}
          tableName={tableName}
          open={showAddColumn}
          onClose={() => setShowAddColumn(false)}
        />
      )}

      {editingRow && tableName && (
        <RuntimeRowEditorDialog
          projectId={projectId}
          tableName={tableName}
          schema={data?.schema ?? []}
          initialRow={editingRow.initialRow}
          rowId={editingRow.rowId}
          open={Boolean(editingRow)}
          onClose={() => setEditingRow(null)}
        />
      )}

      <AlertDialog open={deletingRowId !== null} onOpenChange={(open) => !open && setDeletingRowId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('runtime.database.deleteRowConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('runtime.database.deleteRowConfirmDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
                handleDeleteRow()
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteRow.isPending}
            >
              {t('runtime.database.deleteRow')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
