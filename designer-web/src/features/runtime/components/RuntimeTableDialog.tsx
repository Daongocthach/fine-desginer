import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/common/components/ui/table'
import { getErrorMessage } from '@/services/api'
import { useRuntimeTableData } from '../hooks/useRuntimeAdmin'

const PAGE_SIZE = 50

export interface RuntimeTableDialogProps {
  projectId: string
  tableName: string | null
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

/** Read-only modal dialog browsing rows of a runtime SQLite table (50 rows/page). */
export function RuntimeTableDialog({ projectId, tableName, onClose }: RuntimeTableDialogProps) {
  const { t } = useTranslation()
  const [prevTable, setPrevTable] = useState(tableName)
  const [page, setPage] = useState(0)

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

  return (
    <Dialog open={Boolean(tableName)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85vh] max-w-4xl flex-col gap-3">
        <DialogHeader>
          <DialogTitle>{t('runtime.database.tableDialogTitle', { name: tableName ?? '' })}</DialogTitle>
          <DialogDescription>{t('runtime.database.tableDialogDescription')}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-auto rounded-md border border-border">
          {isPending ? (
            <p role="status" className="p-4 text-center text-sm text-muted-foreground">
              {t('runtime.database.loading')}
            </p>
          ) : isError ? (
            <p role="alert" className="p-4 text-center text-sm text-destructive">
              {getErrorMessage(error, t('runtime.database.loadError'))}
            </p>
          ) : !data || data.rows.length === 0 ? (
            <p className="p-4 text-center text-sm text-muted-foreground">
              {t('runtime.database.emptyTable')}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {data.columns.map((col) => (
                    <TableHead key={col} className="whitespace-nowrap font-semibold">
                      {col}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((row, rIdx) => (
                  <TableRow key={rIdx}>
                    {row.map((cell, cIdx) => (
                      <TableCell key={cIdx} className="max-w-xs truncate text-xs">
                        {formatCellValue(cell)}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        <DialogFooter className="flex items-center justify-between gap-2 border-t border-border pt-2 sm:justify-between">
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
  )
}
