import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, X } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Textarea } from '@/common/components/ui/textarea'
import { Dialog, DialogContent, DialogTitle } from '@/common/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { getErrorMessage } from '@/services/api'
import type { Tag } from '@/features/tags/types'
import type { Datasource } from '../types'
import { POLL_INTERVAL_MS, useDatabaseQueryTags } from '../hooks/useDatabaseQueryTags'
import { databaseCellTag } from '../utils/database-query.utils'
import { DeleteDatabaseQueryDialog } from './DeleteDatabaseQueryDialog'

export function DatabaseQueryTagDialog({
  projectId,
  datasource,
  onPickTag,
  onClose,
}: {
  projectId: string
  datasource: Datasource | null
  /** Absent: the query is only edited (no widget to bind), cells have no attach button. */
  onPickTag?: (tag: Tag) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const model = useDatabaseQueryTags(projectId, datasource, onPickTag, onClose)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { result } = model
  const pollIntervalInvalid =
    !Number.isInteger(model.pollIntervalMs) ||
    model.pollIntervalMs < POLL_INTERVAL_MS.min ||
    model.pollIntervalMs > POLL_INTERVAL_MS.max
  const message = model.error
    ? getErrorMessage(model.error, t('queryTags.failed'))
    : result && !result.success
      ? (result.message ?? t('queryTags.failed'))
      : result?.truncated
        ? t('queryTags.truncated')
        : undefined
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="flex h-[calc(100dvh-32px)] w-[calc(100vw-32px)] max-w-none flex-col gap-3 border-0 p-4"
      >
        <DialogTitle className="sr-only">{t('queryTags.title')}</DialogTitle>
        <div className="flex shrink-0 flex-wrap items-end gap-2">
          <Input
            label={t('queryTags.name')}
            placeholder={t('queryTags.namePlaceholder')}
            value={model.name}
            onChange={(event) => model.setName(event.target.value)}
            disabled={model.busy}
            containerClassName="min-w-32 flex-1"
          />
          <Select value={model.connectionId} onValueChange={model.setConnectionId} disabled={model.busy}>
            <SelectTrigger label={t('queryTags.connection')} containerClassName="min-w-36 flex-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {model.connections.data?.items.map((connection) => (
                <SelectItem key={connection.id} value={connection.id}>
                  {connection.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={model.keyColumn ?? '__single__'}
            onValueChange={(value) => model.setKeyColumn(value === '__single__' ? null : value)}
            disabled={model.busy}
          >
            <SelectTrigger label={t('queryTags.key')} containerClassName="min-w-32 flex-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__single__">{t('queryTags.single')}</SelectItem>
              {model.keyColumn && !result?.columns.some((column) => column.key === model.keyColumn) && (
                <SelectItem value={model.keyColumn}>{model.keyColumn}</SelectItem>
              )}
              {result?.columns.map((column) => (
                <SelectItem key={column.key} value={column.key}>
                  {column.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            type="number"
            label={t('queryTags.pollInterval')}
            min={POLL_INTERVAL_MS.min}
            max={POLL_INTERVAL_MS.max}
            step={500}
            value={Number.isNaN(model.pollIntervalMs) ? '' : model.pollIntervalMs}
            onChange={(event) =>
              model.setPollIntervalMs(event.target.value === '' ? Number.NaN : Number(event.target.value))
            }
            aria-invalid={pollIntervalInvalid || undefined}
            disabled={model.busy}
            containerClassName="w-28"
          />
          <Button
            variant="outline"
            disabled={model.busy || !model.connectionId || !model.sql.trim()}
            onClick={() => model.run.mutate()}
          >
            {t('queryTags.run')}
          </Button>
          {model.saved && !onPickTag && (
            <Button
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={model.busy}
              onClick={() => setConfirmDelete(true)}
            >
              {t('common.delete')}
            </Button>
          )}
          <Button disabled={model.busy || !model.valid} onClick={() => model.save.mutate()}>
            {t('common.save')}
          </Button>
          <Button variant="ghost" size="icon" aria-label={t('common.close')} onClick={onClose}>
            <X className="size-4" />
          </Button>
        </div>
        <Textarea
          label={t('queryTags.sql')}
          labelClassName="sr-only"
          rows={4}
          placeholder={t('queryTags.sqlPlaceholder')}
          className="resize-none font-mono"
          value={model.sql}
          disabled={model.busy}
          onChange={(event) => model.setSql(event.target.value)}
        />
        <div className="min-h-0 flex-1 overflow-auto" aria-busy={model.busy}>
          {message ? (
            <p role="alert" className="py-12 text-center text-xs text-destructive">
              {message}
            </p>
          ) : !result?.rows.length ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              {t(model.run.isPending ? 'common.loading' : 'queryTags.empty')}
            </p>
          ) : (
            <Table wrapperClassName="overflow-visible">
              <TableHeader className="sticky top-0 z-10 bg-popover">
                <TableRow>
                  {result.columns.map((column) => (
                    <TableHead key={column.key} className={column.type === 'number' ? 'pr-12 text-right' : ''}>
                      {column.name}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.rows.map((row, index) => (
                  <TableRow key={index}>
                    {result.columns.map((column) => {
                      const key = model.keyColumn === null ? '' : String(row[model.keyColumn])
                      const address = databaseCellTag(model.name, key, column).address
                      const attached = model.tags.some(
                        (tag) => tag.datasourceId === model.datasourceId && tag.externalId === address,
                      )
                      const canPick =
                        Boolean(onPickTag) &&
                        column.key !== model.keyColumn &&
                        (model.keyColumn === null
                          ? index === 0
                          : result.columns.some((item) => item.key === model.keyColumn))
                      return (
                        <TableCell key={column.key} className="group/cell relative pr-12 tabular-nums">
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
                              aria-label={t('queryTags.attach', { key, column: column.name })}
                              className="absolute right-1 top-1/2 -translate-y-1/2 opacity-0 group-hover/cell:opacity-100 focus-visible:opacity-100 disabled:opacity-0"
                              onClick={() => model.pick.mutate({ key, column })}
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
        <DeleteDatabaseQueryDialog
          name={model.name}
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          onConfirm={() => model.remove.mutate()}
        />
      </DialogContent>
    </Dialog>
  )
}
