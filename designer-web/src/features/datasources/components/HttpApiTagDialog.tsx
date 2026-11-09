import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Textarea } from '@/common/components/ui/textarea'
import { Dialog, DialogContent, DialogTitle } from '@/common/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { getErrorMessage } from '@/services/api'
import type { Tag } from '@/features/tags/types'
import type { Datasource } from '../types'
import { useHttpApiTags } from '../hooks/useHttpApiTags'
import { POLL_INTERVAL_MS } from '../constants/table-tags.constants'
import { CellTagTable } from './CellTagTable'
import { DeleteDatabaseQueryDialog } from './DeleteDatabaseQueryDialog'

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
  const [expanded, setExpanded] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { result } = model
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
        <DialogTitle className="sr-only">{t('httpApiTags.title')}</DialogTitle>
        <div className="flex shrink-0 flex-wrap items-end gap-2">
          <Input
            label={t('queryTags.name')}
            value={model.name}
            onChange={(event) => model.setName(event.target.value)}
            disabled={model.busy}
            containerClassName="min-w-32 flex-1"
          />
          <Select
            value={model.method}
            onValueChange={(value) => model.setMethod(value === 'POST' ? 'POST' : 'GET')}
            disabled={model.busy}
          >
            <SelectTrigger label={t('httpApiTags.method')} containerClassName="w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="GET">{t('httpApiTags.get')}</SelectItem>
              <SelectItem value="POST">{t('httpApiTags.post')}</SelectItem>
            </SelectContent>
          </Select>
          <Input
            label={t('httpApiTags.url')}
            value={model.url}
            onChange={(event) => model.setUrl(event.target.value)}
            disabled={model.busy}
            containerClassName="min-w-60 flex-[3]"
          />
          <Input
            label={t('httpApiTags.rowsPath')}
            value={model.rowsPath}
            onChange={(event) => model.setRowsPath(event.target.value)}
            disabled={model.busy}
            containerClassName="w-28"
          />
          <Select
            value={model.keyColumn ?? '__single__'}
            onValueChange={(value) => model.setKeyColumn(value === '__single__' ? null : value)}
            disabled={model.busy}
          >
            <SelectTrigger label={t('queryTags.key')} containerClassName="min-w-28">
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
            containerClassName="w-28"
          />
          <Button variant="outline" disabled={model.busy || !model.canRun} onClick={() => model.run.mutate()}>
            {t('queryTags.run')}
          </Button>
          {model.saved && !onPickTag && (
            <Button variant="ghost" disabled={model.busy} onClick={() => setConfirmDelete(true)}>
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
        <div className="shrink-0">
          <Button variant="ghost" size="sm" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {t('httpApiTags.headersBody')}
          </Button>
          {expanded && (
            <div className="grid gap-2 md:grid-cols-2">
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
            </div>
          )}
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
