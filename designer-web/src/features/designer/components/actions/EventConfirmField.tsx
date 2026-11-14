import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { Switch } from '@/common/components/ui/switch'
import { Textarea } from '@/common/components/ui/textarea'
import { MAX_CONFIRM_TEXT_LENGTH, type EventConfirm } from '@/features/widgets/utils/event-actions.utils'

/**
 * "Ask for confirmation": the operator confirms once before the whole action
 * list of the event runs; Cancel skips every action. Runtime and preview only.
 */
export function EventConfirmField({
  confirm,
  disabled,
  onChange,
}: {
  confirm?: EventConfirm
  disabled?: boolean
  /** undefined removes the setting. */
  onChange: (confirm: EventConfirm | undefined) => void
}) {
  const { t } = useTranslation()
  const switchId = useId()
  const patch = (next: Partial<EventConfirm>) => onChange({ enabled: true, message: '', ...confirm, ...next })
  const text = (value: string) => value.trim() || undefined
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={switchId} className="text-xs">
          {t('scripts.actions.confirm.enable')}
        </Label>
        <Switch
          id={switchId}
          size="sm"
          checked={Boolean(confirm?.enabled)}
          disabled={disabled}
          onCheckedChange={(checked) =>
            onChange(checked ? { ...confirm, enabled: true, message: confirm?.message ?? '' } : undefined)
          }
        />
      </div>
      {confirm?.enabled && (
        <div className="space-y-2">
          <Input
            label={t('scripts.actions.confirm.title')}
            defaultValue={confirm.title ?? ''}
            maxLength={MAX_CONFIRM_TEXT_LENGTH}
            disabled={disabled}
            onBlur={(event) => patch({ title: text(event.target.value) })}
            className="h-8 text-xs"
          />
          <Textarea
            label={t('scripts.actions.confirm.message')}
            defaultValue={confirm.message}
            maxLength={MAX_CONFIRM_TEXT_LENGTH}
            rows={2}
            disabled={disabled}
            onBlur={(event) => patch({ message: event.target.value.trim() })}
            className="min-h-14 text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              label={t('scripts.actions.confirm.confirmLabel')}
              defaultValue={confirm.confirmLabel ?? ''}
              maxLength={40}
              disabled={disabled}
              onBlur={(event) => patch({ confirmLabel: text(event.target.value) })}
              className="h-8 text-xs"
            />
            <Input
              label={t('scripts.actions.confirm.cancelLabel')}
              defaultValue={confirm.cancelLabel ?? ''}
              maxLength={40}
              disabled={disabled}
              onBlur={(event) => patch({ cancelLabel: text(event.target.value) })}
              className="h-8 text-xs"
            />
          </div>
          <p className="text-2xs text-muted-foreground">{t('scripts.actions.confirm.hint')}</p>
        </div>
      )}
    </div>
  )
}
