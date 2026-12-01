import type { DragEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/common/components/ui/tooltip'
import { formatVariableValue } from '@/features/variables/utils/variable.utils'
import { cn } from '@/utils/cn'
import type { TableTagItem } from '../../utils/tag-table-item.utils'
import { TreeGuide } from './TreeGuide'

export interface TagReading {
  value: unknown
  quality: string
}

export interface TagListRowProps {
  tag: TableTagItem
  used?: boolean
  reading?: TagReading
  isLast: boolean
  /** Picking adds an attach button next to the menu, so the row keeps more room on the right. */
  picking: boolean
  onDragStart: (event: DragEvent<HTMLElement>) => void
  /** Row details and actions, shown in the hover card. */
  tooltipActions?: ReactNode
  actions: ReactNode
}

/**
 * One tag of the tag manager: name and live value only. The value keeps up to 40% of the row and the
 * name takes the rest; the type, scope and actions live in the hover card. A used tag gets a dot on the rail.
 */
export function TagListRow({
  tag,
  used = false,
  reading,
  isLast,
  picking,
  onDragStart,
  actions,
  tooltipActions,
}: TagListRowProps) {
  const { t } = useTranslation()
  const hasValue = Boolean(reading) && !/^bad/i.test(reading!.quality) && reading!.value !== undefined
  const valueText = hasValue ? formatVariableValue(reading!.value, 120) : '—'
  const value = hasValue ? reading!.value : undefined
  const valueTone = !hasValue
      ? 'text-muted-foreground/50'
      : value === true
        ? 'font-medium text-success'
        : value === null || value === false
          ? 'text-muted-foreground'
          : 'text-foreground'

  return (
    <div className="group/row relative h-full pl-5">
      <TreeGuide isLast={isLast} />
      {used && (
        <span
          aria-hidden="true"
          data-tag-used={tag.id}
          className="absolute top-1/2 left-0 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary"
        />
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            draggable
            tabIndex={0}
            onDragStart={onDragStart}
            data-tag-row={tag.id}
            className={cn(
              'flex h-full w-full cursor-grab items-center gap-3 rounded-md pl-1.5 text-xs transition-colors hover:bg-accent/60 focus:bg-accent/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
              picking ? 'pr-10' : 'pr-2',
            )}
          >
            <span className="min-w-0 truncate text-foreground">{tag.name}</span>
            {used && <span className="sr-only">{t('designer.tagUsages.usedBadge')}</span>}
            <span
              data-tag-value={tag.id}
              className={cn('ml-auto max-w-[40%] shrink-0 truncate text-right font-mono text-2xs tabular-nums', valueTone)}
            >
              {valueText}
            </span>
          </div>
        </TooltipTrigger>
        <TooltipContent side="right" align="start" className="w-56 max-w-sm bg-popover p-1 text-popover-foreground">
          {tooltipActions}
        </TooltipContent>
      </Tooltip>
      <div className="absolute top-1/2 right-0.5 flex -translate-y-1/2 items-center gap-1">{actions}</div>
    </div>
  )
}
