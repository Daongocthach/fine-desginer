import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { cn } from '@/utils/cn'
import type { WidgetComponentProps } from '../../types'
import {
  controlName,
  disabledClass,
  fieldStyle,
  optionList,
  runtimeControlClass,
} from '../../utils/control-widgets.utils'
import { widgetText as text } from '../../utils/widget-values.utils'

export function SelectWidget({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const options = optionList(config.options)
  const selected = String(value ?? config.value ?? options[0]?.value ?? '')
  const selectedLabel = options.find((option) => option.value === selected)?.label ?? selected
  if (onValueChange) {
    // Radix forbids '' as an item value; '' as the select value shows the placeholder.
    const items = options.filter((option) => option.value !== '')
    return (
      <Select
        value={items.some((option) => option.value === selected) ? selected : ''}
        onValueChange={(next) => void onValueChange(next)}
      >
        <SelectTrigger
          aria-label={controlName(widget, t('designer.palette.items.SELECT'))}
          aria-busy={writePending || undefined}
          className={cn('h-full w-full', runtimeControlClass(writePending))}
          style={fieldStyle(config)}
        >
          <SelectValue placeholder={text(config.placeholder, t('widgets.fallback.select'))} />
        </SelectTrigger>
        <SelectContent>
          {items.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )
  }
  return (
    <div
      className={`flex h-full w-full items-center justify-between rounded-md border border-hmi-border bg-hmi-surface px-3 text-sm text-hmi-text${disabledClass(config)}`}
      style={fieldStyle(config)}
    >
      <span className="truncate">{selectedLabel || text(config.placeholder, t('widgets.fallback.select'))}</span>
      <ChevronDown size={16} className="shrink-0 text-hmi-text-muted" />
    </div>
  )
}
