import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import type { Tag } from '@/features/tags/types'
import { cellTag, type CellColumn } from '../utils/cell-tag.utils'

interface TableModel {
  busy: boolean
  keyColumn: string | null
  name: string
  tags: Tag[]
  datasourceId?: string
  valid: boolean
  tagsReady: boolean
  pick: { mutate: (cell: { key: string; column: CellColumn }) => void }
}
export function CellTagTable({
  model,
  result,
  message,
  loading,
  canPickTag,
}: {
  model: TableModel
  result?: { columns: CellColumn[]; rows: Record<string, unknown>[] }
  message?: string
  loading: boolean
  canPickTag: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="flex min-h-0 flex-1 flex-col p-3">
      <div className="flex min-h-0 flex-1 flex-col" aria-busy={model.busy}>
        {message ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border bg-card">
            <p role="alert" className="py-12 text-center text-xs text-destructive">
              {message}
            </p>
          </div>
        ) : !result?.rows.length ? (
          <div className="flex min-h-0 flex-1 items-center justify-center rounded-lg border border-border bg-card">
            <p className="py-12 text-center text-xs text-muted-foreground">
              {t(loading ? 'common.loading' : 'queryTags.empty')}
            </p>
          </div>
        ) : (
          <Table>
          <TableHeader className="sticky top-0 z-10 bg-card [&_tr]:bg-primary/10">
            <TableRow>
              {result.columns.map((column) => (
                <TableHead
                  key={column.key}
                  className={column.type === 'number' ? 'h-9 pl-3 pr-12 text-right' : 'h-9 px-3'}
                >
                  {column.name ?? column.key}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {result.rows.map((row, index) => (
              <TableRow key={index}>
                {result.columns.map((column) => {
                  const key = model.keyColumn === null ? '' : String(row[model.keyColumn])
                  const address = cellTag(model.name, key, column).address
                  const attached = model.tags.some(
                    (tag) => tag.datasourceId === model.datasourceId && tag.externalId === address,
                  )
                  const canPick =
                    canPickTag &&
                    column.key !== model.keyColumn &&
                    (model.keyColumn === null
                      ? index === 0
                      : result.columns.some((item) => item.key === model.keyColumn))
                  return (
                    <TableCell key={column.key} className="group/cell relative py-2 pl-3 pr-12 tabular-nums">
                      <div className={column.type === 'number' ? 'text-right' : ''}>
                        {String(row[column.key] ?? '')}
                      </div>
                      {attached && column.key !== model.keyColumn && (
                        <span
                          aria-label={t('queryTags.attached')}
                          className="absolute right-10 top-1/2 size-1.5 rounded-full bg-primary"
                        />
                      )}
                      {canPick && (
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          disabled={model.busy || !model.valid || !model.tagsReady}
                          aria-label={t('queryTags.attach', { key, column: column.name ?? column.key })}
                          className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover/cell:opacity-100 focus-visible:opacity-100 disabled:opacity-0"
                          onClick={() =>
                            model.pick.mutate({ key, column: { ...column, name: column.name ?? column.key } })
                          }
                        >
                          <Plus className="size-3.5" />
                        </Button>
                      )}
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      </div>
    </div>
  )
}
