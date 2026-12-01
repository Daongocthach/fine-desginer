import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { paintFallbackColor, paintToCss } from '@/common/utils/color-paint.utils'
import { useScreenLocalValues, useWidgetLocalValue } from '@/features/project-code/script-host/screen-local-values'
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

/** Colours of the open menu; unset colours keep the theme's popover colours. */
function menuStyle(config: { menuBackground?: unknown; menuTextColor?: unknown }): CSSProperties {
  const style: CSSProperties = {}
  if (typeof config.menuBackground === 'string' && config.menuBackground)
    Object.assign(style, paintToCss(config.menuBackground, 'background'))
  if (typeof config.menuTextColor === 'string' && config.menuTextColor)
    style.color = paintFallbackColor(config.menuTextColor)
  return style
}

/** Items of a menu with its own colours take the menu's text colour and a translucent highlight. */
function menuItemClass(config: { menuBackground?: unknown }): string | undefined {
  return typeof config.menuBackground === 'string' && config.menuBackground
    ? 'text-[inherit] focus:bg-current/10 focus:text-[inherit]'
    : undefined
}

/**
 * A select with a write tag sends its choice to the tag. Without one, in runtime and preview, the choice
 * is kept on the screen (scripts read it with `ctx.widget(name).value`); the configured value is the default.
 */
export function SelectWidget({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const options = optionList(config.options)
  const screenValues = useScreenLocalValues()
  const { localValue, setLocalValue } = useWidgetLocalValue(widget, config.value)
  const localChoice = !onValueChange && screenValues !== null
  const current = localChoice && localValue !== undefined ? localValue : value
  const selected = String(current ?? config.value ?? options[0]?.value ?? '')
  const selectedLabel = options.find((option) => option.value === selected)?.label ?? selected
  if (onValueChange || localChoice) {
    // Radix forbids '' as an item value; '' as the select value shows the placeholder.
    const items = options.filter((option) => option.value !== '')
    const change = (next: string) => (onValueChange ? void onValueChange(next) : setLocalValue(next))
    return (
      <Select
        value={items.some((option) => option.value === selected) ? selected : ''}
        onValueChange={change}
      >
        <SelectTrigger
          aria-label={controlName(widget, t('designer.palette.items.SELECT'))}
          aria-busy={writePending || undefined}
          className={cn('h-full w-full outline-none ring-0 focus:ring-0 focus-visible:ring-0 focus:border-inherit', runtimeControlClass(writePending))}
          style={fieldStyle(config)}
        >
          <SelectValue placeholder={text(config.placeholder, t('widgets.fallback.select'))} />
        </SelectTrigger>
        <SelectContent className="border-transparent outline-none ring-0 focus:outline-none focus-visible:ring-0" style={menuStyle(config)}>
          {items.map((option) => (
            <SelectItem key={option.value} value={option.value} className={menuItemClass(config)}>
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
