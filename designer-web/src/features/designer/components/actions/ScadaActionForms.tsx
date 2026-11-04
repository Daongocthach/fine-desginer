import { useTranslation } from 'react-i18next'
import { NumberInput } from '@/common/components/ui/number-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Textarea } from '@/common/components/ui/textarea'
import type { WidgetAction } from '@/features/widgets/types'
import {
  DEFAULT_REPEAT_INTERVAL_MS,
  MAX_NOTIFY_MESSAGE_LENGTH,
  MAX_REPEAT_INTERVAL_MS,
  MIN_REPEAT_INTERVAL_MS,
  NOTIFY_TONES,
  repeatIntervalMs,
} from '@/features/widgets/utils/event-actions.utils'

export interface LanguageOption {
  locale: string
  displayName: string
}

type ActionFormProps = { action: WidgetAction; onChange: (action: WidgetAction) => void }

function configOf(action: WidgetAction): Record<string, unknown> {
  return (action.config ?? {}) as Record<string, unknown>
}

function withConfig(action: WidgetAction, patch: Record<string, unknown>): WidgetAction {
  return { ...action, config: { ...configOf(action), ...patch } as WidgetAction['config'] }
}

/** WHILE_PRESSED: how often the chain repeats while the widget is held. */
export function RepeatIntervalField({
  intervalMs,
  onChange,
}: {
  intervalMs?: number
  onChange: (intervalMs: number) => void
}) {
  const { t } = useTranslation()
  return (
    <NumberInput
      label={t('scripts.actions.repeatInterval')}
      value={intervalMs ?? DEFAULT_REPEAT_INTERVAL_MS}
      min={MIN_REPEAT_INTERVAL_MS}
      max={MAX_REPEAT_INTERVAL_MS}
      step={50}
      onValueChange={(value) => onChange(repeatIntervalMs(value))}
      className="h-8 text-xs"
    />
  )
}

/** NOTIFY: a message shown to the operator, with its tone. */
export function NotifyActionForm({ action, onChange }: ActionFormProps) {
  const { t } = useTranslation()
  const config = configOf(action)
  const tone = typeof config.tone === 'string' ? config.tone : 'info'
  return (
    <div className="space-y-2">
      <Textarea
        key={action.id}
        label={t('scripts.actions.notifyMessage')}
        defaultValue={typeof config.message === 'string' ? config.message : ''}
        maxLength={MAX_NOTIFY_MESSAGE_LENGTH}
        rows={2}
        onBlur={(event) => onChange(withConfig(action, { message: event.target.value.trim() }))}
        className="min-h-14 text-xs"
      />
      <Select value={tone} onValueChange={(value) => onChange(withConfig(action, { tone: value }))}>
        <SelectTrigger label={t('scripts.actions.notifyTone')} className="h-8 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="text-xs">
          {NOTIFY_TONES.map((item) => (
            <SelectItem key={item} value={item}>
              {t(`scripts.actions.notifyTones.${item}`)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

/** SET_LANGUAGE: one of the project's languages. */
export function SetLanguageActionForm({
  action,
  languages,
  onChange,
}: ActionFormProps & { languages: readonly LanguageOption[] }) {
  const { t } = useTranslation()
  const locale = configOf(action).locale
  const value = typeof locale === 'string' ? locale : ''
  const missing = value !== '' && !languages.some((language) => language.locale === value)
  return (
    <div className="space-y-1">
      <Select value={value} onValueChange={(next) => onChange(withConfig(action, { locale: next }))}>
        <SelectTrigger label={t('scripts.actions.language')} className="h-8 text-xs">
          <SelectValue placeholder={t('scripts.actions.selectLanguage')} />
        </SelectTrigger>
        <SelectContent className="text-xs">
          {missing && (
            <SelectItem value={value} disabled>
              {t('scripts.actions.languageMissing', { locale: value })}
            </SelectItem>
          )}
          {languages.map((language) => (
            <SelectItem key={language.locale} value={language.locale}>
              {language.displayName || language.locale}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {languages.length === 0 && <p className="text-2xs text-muted-foreground">{t('scripts.actions.noLanguages')}</p>}
    </div>
  )
}
