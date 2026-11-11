import { useTranslation } from 'react-i18next'
import { Input } from '@/common/components/ui/input'

/** Test values of the `{{name}}` variables: used by Send, never saved with the function. */
export function RestVarsEditor({
  names,
  values,
  disabled,
  onChange,
}: {
  names: readonly string[]
  values: Record<string, string>
  disabled: boolean
  onChange: (name: string, value: string) => void
}) {
  const { t } = useTranslation()
  if (names.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border py-8 text-center text-xs text-muted-foreground">
        {t('restApi.varsEmpty')}
      </p>
    )
  }
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">{t('restApi.varsHint')}</p>
      <div className="grid gap-3 md:grid-cols-2">
        {names.map((name) => (
          <Input
            key={name}
            label={name}
            value={values[name] ?? ''}
            disabled={disabled}
            placeholder={t('restApi.varPlaceholder')}
            className="font-mono"
            onChange={(event) => onChange(name, event.target.value)}
          />
        ))}
      </div>
    </div>
  )
}
