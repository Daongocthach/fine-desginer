import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Switch } from '@/common/components/ui/switch'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { useSaveTagMonitoring, useTagMonitoring } from '../hooks/useMonitoring'
import { ALARM_KINDS, type AlarmKind, type TagAlarmDefinition, type TagMonitoring } from '../types/monitoring.types'

interface TagMonitoringDialogProps {
  projectId: string
  tag: { id: string; name: string } | null
  canEdit: boolean
  onClose: () => void
}

const NUMERIC: readonly AlarmKind[] = ['HIHI', 'HI', 'LO', 'LOLO']

function optionalNumber(text: string): number | null {
  const trimmed = text.trim().replace(',', '.')
  if (!trimmed) return null
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : null
}

/** Alarms (limits, priority, message, delay) and historian settings of one tag. */
export function TagMonitoringDialog({ projectId, tag, canEdit, onClose }: TagMonitoringDialogProps) {
  const { t } = useTranslation()
  const query = useTagMonitoring(projectId, tag?.id)
  return (
    <Dialog open={Boolean(tag)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[88dvh] max-w-3xl flex-col gap-3 overflow-hidden">
        <DialogHeader>
          <DialogTitle>{t('monitoring.tagDialog.title', { name: tag?.name ?? '' })}</DialogTitle>
          <DialogDescription>{t('monitoring.tagDialog.description')}</DialogDescription>
        </DialogHeader>
        {query.error ? (
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(query.error, t('monitoring.tagDialog.loadError'))}
          </p>
        ) : !query.data || !tag ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t('monitoring.tagDialog.loading')}
          </p>
        ) : (
          <MonitoringForm
            key={query.dataUpdatedAt}
            projectId={projectId}
            tagId={tag.id}
            initial={query.data}
            canEdit={canEdit}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function MonitoringForm({
  projectId,
  tagId,
  initial,
  canEdit,
  onClose,
}: {
  projectId: string
  tagId: string
  initial: TagMonitoring
  canEdit: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const save = useSaveTagMonitoring(projectId)
  const [historyEnabled, setHistoryEnabled] = useState(initial.historyEnabled)
  const [historyDeadband, setHistoryDeadband] = useState(String(initial.historyDeadband ?? 0))
  const [alarms, setAlarms] = useState<TagAlarmDefinition[]>(initial.alarms)
  const update = (index: number, patch: Partial<TagAlarmDefinition>) =>
    setAlarms((current) => current.map((alarm, i) => (i === index ? { ...alarm, ...patch } : alarm)))
  const invalid = alarms.findIndex(
    (alarm) =>
      !alarm.message.trim() ||
      (NUMERIC.includes(alarm.kind) && (alarm.limit === null || alarm.limit === undefined)) ||
      ((alarm.kind === 'EQ' || alarm.kind === 'NE') && !alarm.limitText?.trim() && (alarm.limit ?? null) === null),
  )

  const submit = async () => {
    try {
      await save.mutateAsync({
        tagId,
        historyEnabled,
        historyDeadband: Math.max(0, optionalNumber(historyDeadband) ?? 0),
        alarms: alarms.map((alarm) => ({
          ...alarm,
          limit:
            NUMERIC.includes(alarm.kind) || alarm.kind === 'EQ' || alarm.kind === 'NE' ? (alarm.limit ?? null) : null,
          limitText: alarm.kind === 'EQ' || alarm.kind === 'NE' ? alarm.limitText || null : null,
        })),
      })
      toast.success(t('monitoring.tagDialog.saved'))
      onClose()
    } catch (error) {
      toast.error(getErrorMessage(error, t('monitoring.tagDialog.saveError')))
    }
  }

  return (
    <>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1 text-sm">
        <section className="space-y-2 rounded-lg border border-border p-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="font-medium">{t('monitoring.tagDialog.history')}</p>
              <p className="text-xs text-muted-foreground">{t('monitoring.tagDialog.historyHint')}</p>
            </div>
            <Switch
              checked={historyEnabled}
              onCheckedChange={setHistoryEnabled}
              disabled={!canEdit}
              aria-label={t('monitoring.tagDialog.history')}
            />
          </div>
          {historyEnabled && (
            <Input
              label={t('monitoring.tagDialog.historyDeadband')}
              hint={t('monitoring.tagDialog.historyDeadbandHint')}
              inputMode="decimal"
              value={historyDeadband}
              onChange={(event) => setHistoryDeadband(event.target.value)}
              disabled={!canEdit}
              className="h-8 max-w-40 text-xs"
            />
          )}
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="font-medium">{t('monitoring.tagDialog.alarms')}</p>
            {canEdit && alarms.length < 20 && (
              <Button
                type="button"
                size="xs"
                variant="outline"
                className="gap-1"
                onClick={() =>
                  setAlarms((current) => [
                    ...current,
                    { kind: 'HI', limit: null, deadband: 0, delayMs: 0, priority: 2, message: '', enabled: true },
                  ])
                }
              >
                <Plus size={12} aria-hidden="true" />
                {t('monitoring.tagDialog.addAlarm')}
              </Button>
            )}
          </div>
          {alarms.length === 0 && <p className="text-xs text-muted-foreground">{t('monitoring.tagDialog.noAlarms')}</p>}
          {alarms.map((alarm, index) => (
            <div
              key={alarm.id ?? `new-${index}`}
              className="grid grid-cols-12 items-end gap-2 rounded-lg border border-border p-2"
            >
              <div className="col-span-3">
                <Select
                  value={alarm.kind}
                  onValueChange={(kind) => update(index, { kind: kind as AlarmKind })}
                  disabled={!canEdit}
                >
                  <SelectTrigger label={t('monitoring.tagDialog.kind')} className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    {ALARM_KINDS.map((kind) => (
                      <SelectItem key={kind} value={kind}>
                        {t(`monitoring.kinds.${kind}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-2">
                {alarm.kind === 'EQ' || alarm.kind === 'NE' ? (
                  <Input
                    label={t('monitoring.tagDialog.value')}
                    value={
                      alarm.limitText ?? (alarm.limit === null || alarm.limit === undefined ? '' : String(alarm.limit))
                    }
                    onChange={(event) => update(index, { limitText: event.target.value, limit: null })}
                    disabled={!canEdit}
                    className="h-8 text-xs"
                  />
                ) : NUMERIC.includes(alarm.kind) ? (
                  <Input
                    label={t('monitoring.tagDialog.limit')}
                    inputMode="decimal"
                    defaultValue={alarm.limit === null || alarm.limit === undefined ? '' : String(alarm.limit)}
                    onBlur={(event) => update(index, { limit: optionalNumber(event.target.value) })}
                    disabled={!canEdit}
                    className="h-8 text-xs"
                    error={alarm.limit === null || alarm.limit === undefined ? ' ' : undefined}
                  />
                ) : null}
              </div>
              <div className="col-span-2">
                {NUMERIC.includes(alarm.kind) && (
                  <Input
                    label={t('monitoring.tagDialog.deadband')}
                    inputMode="decimal"
                    defaultValue={String(alarm.deadband ?? 0)}
                    onBlur={(event) =>
                      update(index, { deadband: Math.max(0, optionalNumber(event.target.value) ?? 0) })
                    }
                    disabled={!canEdit}
                    className="h-8 text-xs"
                  />
                )}
              </div>
              <div className="col-span-2">
                <Input
                  label={t('monitoring.tagDialog.delay')}
                  inputMode="decimal"
                  defaultValue={String((alarm.delayMs ?? 0) / 1000)}
                  onBlur={(event) =>
                    update(index, { delayMs: Math.round(Math.max(0, optionalNumber(event.target.value) ?? 0) * 1000) })
                  }
                  disabled={!canEdit}
                  className="h-8 text-xs"
                />
              </div>
              <div className="col-span-3">
                <Select
                  value={String(alarm.priority ?? 2)}
                  onValueChange={(priority) => update(index, { priority: Number(priority) })}
                  disabled={!canEdit}
                >
                  <SelectTrigger label={t('monitoring.tagDialog.priority')} className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    {[1, 2, 3, 4].map((priority) => (
                      <SelectItem key={priority} value={String(priority)}>
                        {t(`widgets.serverAlarms.priorities.${priority}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-9">
                <Input
                  label={t('monitoring.tagDialog.message')}
                  value={alarm.message}
                  onChange={(event) => update(index, { message: event.target.value })}
                  disabled={!canEdit}
                  className="h-8 text-xs"
                  maxLength={500}
                />
              </div>
              <div className="col-span-2 flex items-center gap-2 pb-1.5">
                <Switch
                  checked={alarm.enabled !== false}
                  onCheckedChange={(enabled) => update(index, { enabled })}
                  disabled={!canEdit}
                  aria-label={t('monitoring.tagDialog.enabled')}
                />
                <span className="text-xs text-muted-foreground">{t('monitoring.tagDialog.enabled')}</span>
              </div>
              <div className="col-span-1 flex justify-end pb-0.5">
                {canEdit && (
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    aria-label={t('monitoring.tagDialog.removeAlarm', { index: index + 1 })}
                    onClick={() => setAlarms((current) => current.filter((_, i) => i !== index))}
                  >
                    <Trash2 size={13} />
                  </Button>
                )}
              </div>
            </div>
          ))}
        </section>
      </div>
      <DialogFooter>
        {invalid >= 0 && (
          <p className="mr-auto self-center text-xs text-destructive">
            {t('monitoring.tagDialog.invalid', { index: invalid + 1 })}
          </p>
        )}
        <Button type="button" variant="ghost" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        {canEdit && (
          <Button type="button" onClick={() => void submit()} disabled={save.isPending || invalid >= 0}>
            {t('common.save')}
          </Button>
        )}
      </DialogFooter>
    </>
  )
}
