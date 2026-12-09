import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Settings2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Textarea } from '@/common/components/ui/textarea'
import { Dialog, DialogBar, DialogContent } from '@/common/components/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { getErrorMessage } from '@/services/api'
import type { Tag } from '@/features/tags/types'
import type { Datasource } from '../types'
import { POLL_INTERVAL_MS, useDatabaseQueryTags } from '../hooks/useDatabaseQueryTags'
import { CellTagTable } from './CellTagTable'
import { DeleteDatabaseQueryDialog } from './DeleteDatabaseQueryDialog'
import { WORKSPACE_DIALOG_SIZE } from '@/common/components/ui/dialog-sizes'
import { cn } from '@/utils/cn'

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
  const [settingsOpen, setSettingsOpen] = useState(false)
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
  const sqlSummary = model.sql.replace(/\s+/g, ' ').trim()
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className={cn(WORKSPACE_DIALOG_SIZE, 'flex flex-col gap-0 border-0 p-0')}
      >
        <DialogBar
          title={datasource?.name || t('queryTags.title')}
          onClose={onClose}
          actions={
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={model.busy || !model.connectionId || !model.sql.trim()}
                onClick={() => model.run.mutate()}
              >
                {t('queryTags.run')}
              </Button>
              <Button size="sm" disabled={model.busy || !model.valid} onClick={() => model.save.mutate()}>
                {t('common.save')}
              </Button>
            </>
          }
        />
        <div className="flex shrink-0 items-end gap-2 px-4 py-3">
          <Input
            label={t('queryTags.name')}
            placeholder={t('queryTags.namePlaceholder')}
            value={model.name}
            onChange={(event) => model.setName(event.target.value)}
            disabled={model.busy}
            containerClassName="w-48"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">{t('queryTags.sql')}</span>
            <SimpleTooltip content={model.sql || t('queryTags.sqlPlaceholder')}>
              <div className="flex h-9 min-w-0 items-center rounded-lg border border-input bg-card px-3 font-mono text-xs text-foreground">
                <span className="truncate">{sqlSummary || t('queryTags.sqlPlaceholder')}</span>
              </div>
            </SimpleTooltip>
          </div>
          <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="icon-sm" aria-label={t('nav.settings')}>
                <Settings2 className="size-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 space-y-3 p-3">
              <div className="grid grid-cols-2 gap-3">
                <Select value={model.connectionId} onValueChange={model.setConnectionId} disabled={model.busy}>
                  <SelectTrigger label={t('queryTags.connection')}>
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
                  <SelectTrigger label={t('queryTags.key')}>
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
              </div>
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
              />
              {model.saved && !onPickTag && (
                <div className="flex justify-end border-t border-border pt-3">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    disabled={model.busy}
                    onClick={() => {
                      setSettingsOpen(false)
                      setConfirmDelete(true)
                    }}
                  >
                    {t('common.delete')}
                  </Button>
                </div>
              )}
            </PopoverContent>
          </Popover>
        </div>
        <div className="shrink-0 p-4">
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
        </div>
        <CellTagTable
          model={model}
          result={result}
          message={message}
          loading={model.run.isPending}
          canPickTag={Boolean(onPickTag)}
        />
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
