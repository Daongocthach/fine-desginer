import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Settings2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Textarea } from '@/common/components/ui/textarea'
import { Dialog, DialogBar, DialogContent } from '@/common/components/ui/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { getErrorMessage } from '@/services/api'
import type { Tag } from '@/features/tags/types'
import type { Datasource } from '../types'
import { useHttpApiTags } from '../hooks/useHttpApiTags'
import { POLL_INTERVAL_MS } from '../constants/table-tags.constants'
import { CellTagTable } from './CellTagTable'
import { DeleteDatabaseQueryDialog } from './DeleteDatabaseQueryDialog'
import { WORKSPACE_DIALOG_SIZE } from '@/common/components/ui/dialog-sizes'
import { cn } from '@/utils/cn'

export function HttpApiTagDialog({
  projectId,
  datasource,
  onPickTag,
  onClose,
}: {
  projectId: string
  datasource: Datasource | null
  onPickTag?: (tag: Tag) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const model = useHttpApiTags(projectId, datasource, onPickTag, onClose)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { result } = model
  const message = model.restOnly
    ? t('httpApiTags.restOnly')
    : model.error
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
        className={cn(WORKSPACE_DIALOG_SIZE, 'flex flex-col gap-0 border-0 p-0')}
      >
        <DialogBar
          title={datasource?.name || t('httpApiTags.title')}
          onClose={onClose}
          actions={
            <>
              <Button
                size="sm"
                variant="outline"
                disabled={model.busy || !model.canRun}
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
        <div className="flex shrink-0 items-end gap-2 border-b border-border px-4 py-3">
          <Input
            label={t('queryTags.name')}
            value={model.name}
            onChange={(event) => model.setName(event.target.value)}
            disabled={model.busy}
            containerClassName="w-48"
          />
          <Input
            label={t('httpApiTags.url')}
            value={model.url}
            onChange={(event) => model.setUrl(event.target.value)}
            disabled={model.busy}
            containerClassName="min-w-0 flex-1"
          />
          <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="icon-sm" aria-label={t('nav.settings')}>
                <Settings2 className="size-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 space-y-3 p-3">
              <div className="grid grid-cols-2 gap-3">
                <Select
                  value={model.method}
                  onValueChange={(value) => model.setMethod(value === 'POST' ? 'POST' : 'GET')}
                  disabled={model.busy}
                >
                  <SelectTrigger label={t('httpApiTags.method')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="GET">{t('httpApiTags.get')}</SelectItem>
                    <SelectItem value="POST">{t('httpApiTags.post')}</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  label={t('httpApiTags.rowsPath')}
                  value={model.rowsPath}
                  onChange={(event) => model.setRowsPath(event.target.value)}
                  disabled={model.busy}
                />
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
                    {result?.columns
                      .filter((column) => column.key)
                      .map((column) => (
                        <SelectItem key={column.key} value={column.key}>
                          {column.key}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <Input
                  label={t('queryTags.pollInterval')}
                  type="number"
                  min={POLL_INTERVAL_MS.min}
                  max={POLL_INTERVAL_MS.max}
                  step={500}
                  value={Number.isNaN(model.pollIntervalMs) ? '' : model.pollIntervalMs}
                  onChange={(event) =>
                    model.setPollIntervalMs(event.target.value === '' ? Number.NaN : Number(event.target.value))
                  }
                  disabled={model.busy}
                />
              </div>
              <Textarea
                label={t('httpApiTags.headers')}
                value={model.headersText}
                onChange={(event) => model.setHeadersText(event.target.value)}
                error={model.headersInvalid ? t('httpApiTags.invalidHeaders') : undefined}
                disabled={model.busy}
                rows={3}
                className="font-mono"
              />
              {model.method === 'POST' && (
                <Textarea
                  label={t('httpApiTags.body')}
                  value={model.body}
                  onChange={(event) => model.setBody(event.target.value)}
                  disabled={model.busy}
                  rows={3}
                  className="font-mono"
                />
              )}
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
          translationPrefix="httpApiTags"
        />
      </DialogContent>
    </Dialog>
  )
}
