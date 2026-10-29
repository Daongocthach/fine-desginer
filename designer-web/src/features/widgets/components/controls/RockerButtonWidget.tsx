import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Minus, Plus } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import { RUNTIME_HIT_TARGET_CLASS } from '../../constants/runtime-controls.constants'
import type { WidgetComponentProps } from '../../types'
import { clampWriteValue } from '../../utils/binding-write.utils'
import { controlName, disabledClass, finiteOrUndefined } from '../../utils/control-widgets.utils'
import { widgetNumber as number, widgetText as text } from '../../utils/widget-values.utils'

export function RockerButtonWidget({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const current = typeof value === 'number' ? value : number(config.value, 0)
  if (onValueChange) {
    const step = finiteOrUndefined(config.step)
    const delta = step !== undefined && step > 0 ? step : 1
    // Clamped to min/max and the step grid: at a bound the button has nothing to write.
    const decreased = clampWriteValue(config, current - delta)
    const increased = clampWriteValue(config, current + delta)
    // No overflow clip on the group (it would cut the hit targets): each button rounds its own outer corners.
    const stepButton = (next: number, label: string, icon: ReactNode, border: string) => (
      <Button
        type="button"
        variant="ghost"
        aria-label={label}
        disabled={next === current}
        onClick={() => void onValueChange(next)}
        className={cn(
          'h-full w-full rounded-none border-hmi-border-subtle p-0 text-inherit shadow-none active:scale-100 ',
          border,
          RUNTIME_HIT_TARGET_CLASS,
        )}
      >
        {icon}
      </Button>
    )
    return (
      <div
        role="group"
        aria-label={controlName(widget, t('designer.palette.items.ROCKER_BUTTON'))}
        aria-busy={writePending || undefined}
        className={cn(
          'grid h-full w-full grid-cols-[2.5rem_1fr_2.5rem] rounded-md border border-hmi-border bg-hmi-surface text-hmi-text ',
          writePending && 'opacity-70',
        )}
      >
        {stepButton(decreased, t('widgets.write.decrease'), <Minus size={16} />, 'rounded-l-[5px] border-r')}
        <span className="grid place-items-center font-mono font-semibold" aria-live="polite">
          {current}
          {text(config.unit)}
        </span>
        {stepButton(increased, t('widgets.write.increase'), <Plus size={16} />, 'rounded-r-[5px] border-l')}
      </div>
    )
  }
  return (
    <div
      className={`grid h-full w-full grid-cols-[2.5rem_1fr_2.5rem] overflow-hidden rounded-md border border-hmi-border bg-hmi-surface text-hmi-text${disabledClass(config)}`}
    >
      <span className="grid place-items-center border-r border-hmi-border-subtle ">
        <Minus size={16} />
      </span>
      <span className="grid place-items-center font-mono font-semibold">
        {current}
        {text(config.unit)}
      </span>
      <span className="grid place-items-center border-l border-hmi-border-subtle ">
        <Plus size={16} />
      </span>
    </div>
  )
}
