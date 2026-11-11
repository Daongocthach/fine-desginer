import type { DragEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/common/components/ui/tooltip'
import { formatVariableValue } from '@/features/variables/utils/variable.utils'
import { cn } from '@/utils/cn'
import { formatTypeBadge, type TableTagItem } from '../../utils/tag-table-item.utils'
import { TreeGuide } from './TreeGuide'

/** Name, type and value columns; narrow enough for the left sidebar. */
export const TAG_ROW_GRID = 'grid-cols-[minmax(0,1fr)_44px_minmax(48px,0.55fr)]'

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
  /** Small marker after the name (e.g. the scope of a variable). */
  badge?: ReactNode
  /** Attach button and row menu, shown on the right. */
  tooltipActions?: ReactNode
  actions: ReactNode
}

/** One tag of the tag manager: tree connector, name, badge type, live value and actions. */
export function TagListRow({
  tag,
  used = false,
  reading,
  isLast,
  picking,
  onDragStart,
  badge,
  actions,
  tooltipActions,
}: TagListRowProps) {
  const { t } = useTranslation()
  const hasValue = Boolean(reading) && !/^bad/i.test(reading!.quality) && reading!.value !== undefined
  const valueText = hasValue ? formatVariableValue(reading!.value, 120) : '—'
  const value = hasValue ? reading!.value : undefined
  const valueTone =
    !hasValue || value === null
      ? 'text-muted-foreground'
      : value === true
        ? 'font-medium text-success'
        : value === false
          ? 'text-muted-foreground'
          : 'text-foreground'

  return (
    <div className="group/row relative h-full pl-4">
      <TreeGuide isLast={isLast} />
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            draggable
            tabIndex={0}
            onDragStart={onDragStart}
            data-tag-row={tag.id}
            className={cn(
              'grid h-full w-full cursor-grab items-center gap-2 rounded-lg pl-2 text-xs transition-colors hover:bg-accent/60 focus:bg-accent/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
              TAG_ROW_GRID,
              picking ? 'pr-10' : 'pr-2',
            )}
          >
            <span className="flex min-w-0 items-center gap-1">
              <span className="truncate text-xs font-normal text-foreground">{tag.name}</span>
              {used && (
                <Badge variant="active" className="shrink-0 px-1 py-0 text-3xs leading-4">
                  {t('designer.tagUsages.usedBadge')}
                </Badge>
              )}
              {badge}
            </span>
            <span className="inline-flex items-center justify-center rounded bg-muted px-1 py-px text-3xs font-medium leading-none text-muted-foreground truncate">
              {formatTypeBadge(tag.type)}
            </span>
            <span
              data-tag-value={tag.id}
              className={cn(
                'min-w-0 truncate text-right font-mono text-2xs tabular-nums',
                valueText === '—' ? 'text-muted-foreground/50' : valueTone,
              )}
            >
              {valueText}
            </span>
          </div>
        </TooltipTrigger>
        <TooltipContent side="right" align="start" className="w-52 max-w-sm bg-popover p-1 text-popover-foreground">
          {tooltipActions}
        </TooltipContent>
      </Tooltip>
      <div className="absolute top-1/2 right-0.5 flex -translate-y-1/2 items-center gap-1">{actions}</div>
    </div>
  )
}
