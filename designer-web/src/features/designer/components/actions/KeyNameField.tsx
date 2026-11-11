import { useTranslation } from 'react-i18next'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import type { WidgetAction } from '@/features/widgets/types'
import { actionKeyName, DEFAULT_KEY_NAME, KEY_NAMES } from '@/features/widgets/utils/event-actions.utils'

/** Key a KEY action waits for (`config.key`). A key set by hand (one character) stays listed. */
export function KeyNameField({
  action,
  disabled,
  onChange,
}: {
  action: WidgetAction
  disabled?: boolean
  onChange: (next: WidgetAction) => void
}) {
  const { t } = useTranslation()
  const current = actionKeyName(action) ?? DEFAULT_KEY_NAME
  const names: readonly string[] = (KEY_NAMES as readonly string[]).includes(current)
    ? KEY_NAMES
    : [current, ...KEY_NAMES]
  return (
    <Select
      value={current}
      disabled={disabled}
      onValueChange={(key) => onChange({ ...action, config: { ...(action.config ?? {}), key } })}
    >
      <SelectTrigger label={t('scripts.actions.keyName')} className="h-8 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="text-xs">
        {names.map((name) => (
          <SelectItem key={name} value={name}>
            {name === ' ' ? 'Space' : name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
