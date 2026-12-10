import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronRight, Settings2, Zap } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/common/components/ui/collapsible'
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/common/components/ui/dropdown-menu'
import { NumberInput } from '@/common/components/ui/number-input'
import {
  DEFAULT_REPEAT_INTERVAL_MS,
  DEFAULT_VALUE_CHANGE_DEBOUNCE_MS,
  isConfirmableEvent,
  MIN_TIMER_INTERVAL_MS,
  type EventActionType,
  type EventOptions,
} from '@/features/widgets/utils/event-actions.utils'
import { cn } from '@/utils/cn'
import type { TagOption } from '../../utils/tag-picker.utils'
import { TagListField } from './ActionForms'
import { EventConfirmField } from './EventConfirmField'
import {
  ACTION_TYPE_GROUPS,
  ACTION_TYPE_ICONS,
  eventHasOptions,
  summarizeEventOptions,
} from './event-action-meta.utils'
import { RepeatIntervalField } from './ScadaActionForms'

/** Icon of an action type; unknown (legacy) types get a generic one. */
export function ActionTypeIcon({ type, className }: { type: string; className?: string }) {
  const Icon = ACTION_TYPE_ICONS[type as EventActionType] ?? Zap
  return <Icon size={12} aria-hidden="true" className={cn('shrink-0 text-muted-foreground', className)} />
}

/** "Add action" menu: action types grouped (navigation / data / system) with icons. */
export function ActionTypeMenuContent({ onSelect }: { onSelect: (type: EventActionType) => void }) {
  const { t } = useTranslation()
  return (
    <DropdownMenuContent align="end" className="w-52 text-xs">
      {ACTION_TYPE_GROUPS.map((group, groupIndex) => (
        <Fragment key={group.key}>
          {groupIndex > 0 && <DropdownMenuSeparator />}
          <DropdownMenuLabel className="py-1 text-2xs font-medium uppercase tracking-wide text-muted-foreground">
            {t(`scripts.actions.actionGroups.${group.key}`)}
          </DropdownMenuLabel>
          {group.types.map((type) => {
            const Icon = ACTION_TYPE_ICONS[type]
            return (
              <DropdownMenuItem key={type} onSelect={() => onSelect(type)} className="gap-2">
                <Icon size={13} aria-hidden="true" className="text-muted-foreground" />
                <span>{t(`scripts.actionTypes.${type}`)}</span>
              </DropdownMenuItem>
            )
          })}
        </Fragment>
      ))}
    </DropdownMenuContent>
  )
}

/**
 * Chain-level options of an event (watched tags, debounce, interval,
 * confirmation) behind one collapsed summary row.
 */
export function EventOptionsSection({
  event,
  options,
  disabled,
  watchableTags,
  onChange,
}: {
  event: string
  options: EventOptions
  disabled?: boolean
  watchableTags?: readonly TagOption[]
  onChange: (patch: Record<string, unknown>) => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const confirmable = isConfirmableEvent(event)
  if (!eventHasOptions(event, confirmable)) return null
  const summary = summarizeEventOptions(
    event,
    options,
    {
      debounceMs: DEFAULT_VALUE_CHANGE_DEBOUNCE_MS,
      timerMs: MIN_TIMER_INTERVAL_MS,
      repeatMs: DEFAULT_REPEAT_INTERVAL_MS,
    },
    t,
  )

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          aria-expanded={open}
          className="h-6 w-full justify-start gap-1.5 px-1 text-left text-2xs font-normal text-muted-foreground hover:text-foreground active:scale-100"
        >
          <Settings2 size={12} aria-hidden="true" className="shrink-0" />
          <span className="shrink-0 font-medium">{t('scripts.actions.options')}</span>
          {summary.length > 0 && <span className="min-w-0 flex-1 truncate">· {summary.join(' · ')}</span>}
          <ChevronRight
            size={12}
            aria-hidden="true"
            className={cn('ml-auto shrink-0 transition-transform duration-150', open && 'rotate-90')}
          />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-2 pb-1 pl-5 pr-1 pt-1.5">
        {event === 'VALUE_CHANGE' && (
          <>
            {watchableTags && (
              <TagListField
                label={t('scripts.actions.watchTags')}
                tags={watchableTags}
                value={options.tagIds ?? []}
                onChange={(ids) => onChange({ tagIds: ids.length ? ids : undefined })}
              />
            )}
            <NumberInput
              label={t('scripts.actions.debounce')}
              value={options.debounceMs ?? DEFAULT_VALUE_CHANGE_DEBOUNCE_MS}
              min={0}
              max={60000}
              step={50}
              onValueChange={(value) => onChange({ debounceMs: value })}
              className="h-8 text-xs"
            />
          </>
        )}
        {event === 'TIMER' && (
          <NumberInput
            label={t('scripts.actions.interval')}
            value={options.intervalMs ?? MIN_TIMER_INTERVAL_MS}
            min={MIN_TIMER_INTERVAL_MS}
            max={24 * 60 * 60 * 1000}
            step={500}
            onValueChange={(value) => onChange({ intervalMs: Math.max(MIN_TIMER_INTERVAL_MS, value) })}
            className="h-8 text-xs"
          />
        )}
        {event === 'WHILE_PRESSED' && (
          <RepeatIntervalField intervalMs={options.intervalMs} onChange={(intervalMs) => onChange({ intervalMs })} />
        )}
        {confirmable && (
          <EventConfirmField
            confirm={options.confirm}
            disabled={disabled}
            onChange={(confirm) => onChange({ confirm })}
          />
        )}
      </CollapsibleContent>
    </Collapsible>
  )
}
