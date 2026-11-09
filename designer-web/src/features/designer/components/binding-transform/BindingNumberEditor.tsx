import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/common/components/ui/input'
import { Button } from '@/common/components/ui/button'
import type { WidgetConfig } from '@/features/widgets/types'
import { rangeConversion } from '../../utils/binding-transform.utils'

interface Props {
  transform: WidgetConfig
  disabled?: boolean
  update: (patch: WidgetConfig) => void
}

export function BindingNumberFormat({ transform, disabled, update }: Props) {
  const { t } = useTranslation()
  return (
    <div className="space-y-3">
      <Input
        type="number"
        min={0}
        max={10}
        label={t('designer.binding.guide.decimals')}
        hint={t('designer.binding.guide.decimalsHelp')}
        defaultValue={typeof transform.decimals === 'number' ? transform.decimals : ''}
        disabled={disabled}
        onBlur={(event) => {
          const value = event.target.value.trim()
          const number = Number(value)
          if (!value || (Number.isInteger(number) && number >= 0 && number <= 10))
            update({ decimals: value ? number : undefined })
        }}
      />
      <Input
        key={String(transform.format)}
        label={t('designer.binding.guide.displayTemplate')}
        hint={t('designer.binding.guide.displayHelp')}
        defaultValue={typeof transform.format === 'string' ? transform.format : ''}
        placeholder="{value} °C"
        disabled={disabled}
        onBlur={(event) => update({ format: event.target.value.trim() ? event.target.value : undefined })}
      />
      <div className="flex flex-wrap gap-2">
        {['°C', 'bar', '%'].map((unit) => (
          <Button
            key={unit}
            type="button"
            variant="outline"
            size="xs"
            disabled={disabled}
            onClick={() => update({ format: `{value} ${unit}` })}
          >
            {unit}
          </Button>
        ))}
      </div>
    </div>
  )
}

export function BindingRangeEditor({ transform, disabled, update }: Props) {
  const { t } = useTranslation()
  const [range, setRange] = useState(() => ({
    inputFrom: '0',
    inputTo: '1',
    outputFrom: String(transform.offset ?? 0),
    outputTo: String(Number(transform.scale ?? 1) + Number(transform.offset ?? 0)),
  }))
  const [error, setError] = useState(false)
  const setEndpoint = (key: keyof typeof range, text: string) => {
    const next = { ...range, [key]: text }
    setRange(next)
    const conversion = Object.values(next).some((value) => !value.trim())
      ? null
      : rangeConversion(Number(next.inputFrom), Number(next.inputTo), Number(next.outputFrom), Number(next.outputTo))
    setError(!conversion)
    if (conversion) update(conversion)
  }
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{t('designer.binding.guide.rangeHelp')}</p>
      <div className="grid grid-cols-2 gap-3">
        {(Object.keys(range) as Array<keyof typeof range>).map((key) => (
          <Input
            key={key}
            label={t(`designer.binding.guide.${key}`)}
            inputMode="decimal"
            value={range[key]}
            disabled={disabled}
            onChange={(event) => setEndpoint(key, event.target.value)}
          />
        ))}
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {t('designer.binding.guide.invalidRange')}
        </p>
      )}
      <p className="text-xs text-muted-foreground">{t('designer.binding.guide.limitsHelp')}</p>
      <div className="grid grid-cols-2 gap-3">
        {(['min', 'max'] as const).map((key) => (
          <Input
            key={key}
            type="number"
            label={t(`designer.binding.${key}`)}
            defaultValue={typeof transform[key] === 'number' ? transform[key] : ''}
            disabled={disabled}
            onBlur={(event) => {
              const text = event.target.value.trim()
              if (!text || Number.isFinite(Number(text))) update({ [key]: text ? Number(text) : undefined })
            }}
          />
        ))}
      </div>
      {typeof transform.multiplier === 'number' && (
        <Input
          type="number"
          label={t('designer.binding.guide.multiplier')}
          value={transform.multiplier}
          disabled={disabled}
          onChange={(event) => {
            const text = event.target.value.trim()
            if (!text || Number.isFinite(Number(text))) update({ multiplier: text ? Number(text) : undefined })
          }}
        />
      )}
      <Button
        type="button"
        variant="outline"
        size="xs"
        disabled={disabled}
        onClick={() => {
          setRange({ inputFrom: '0', inputTo: '1', outputFrom: '0', outputTo: '1' })
          setError(false)
          update({ scale: undefined, offset: undefined, min: undefined, max: undefined, multiplier: undefined })
        }}
      >
        {t('designer.binding.guide.resetRange')}
      </Button>
    </div>
  )
}
