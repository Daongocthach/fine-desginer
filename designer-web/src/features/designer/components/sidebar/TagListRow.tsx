import type { DragEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { formatVariableValue } from '@/features/variables/utils/variable.utils'
import { cn } from '@/utils/cn'
import { tagRowTooltip, typeLabel, type TableTagItem } from '../../utils/tag-table-item.utils'
import { TreeGuide } from './TreeGuide'

/** Name, type and value columns; narrow enough for the left sidebar. */
export const TAG_ROW_GRID = 'grid-cols-[minmax(0,1fr)_52px_minmax(48px,0.55fr)]'

export interface TagReading {
  value: unknown
  quality: string
}

export interface TagListRowProps {
  tag: TableTagItem
  reading?: TagReading
  isLast: boolean
  /** Picking adds an attach button next to the menu, so the row keeps more room on the right. */
  picking: boolean
  onDragStart: (event: DragEvent<HTMLElement>) => void
  /** Attach button and row menu, shown on the right. */
  actions: ReactNode
}

/** One tag of the tag manager: tree connector, name, uppercase type, live value and actions. */
export function TagListRow({ tag, reading, isLast, picking, onDragStart, actions }: TagListRowProps) {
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
      <div
        draggable
        onDragStart={onDragStart}
        data-tag-row={tag.id}
        className={cn(
          'grid h-full w-full cursor-grab items-center gap-2 rounded-lg pl-2 text-xs transition-colors hover:bg-accent/60',
          TAG_ROW_GRID,
          picking ? 'pr-28' : 'pr-7',
        )}
      >
        <SimpleTooltip content={tagRowTooltip(tag)}>
          <span className="truncate font-medium text-foreground">{tag.name}</span>
        </SimpleTooltip>
        <SimpleTooltip content={typeLabel(tag.type)}>
          <span className="truncate font-mono text-2xs tracking-wide text-muted-foreground uppercase">
            {typeLabel(tag.type)}
          </span>
        </SimpleTooltip>
        <SimpleTooltip content={hasValue ? `${valueText} · ${reading!.quality}` : t('variables.valueUnavailable')}>
          <span data-tag-value={tag.id} className={cn('min-w-0 truncate font-mono text-2xs tabular-nums', valueTone)}>
            {valueText}
          </span>
        </SimpleTooltip>
      </div>
      <div className="absolute top-1/2 right-0.5 flex -translate-y-1/2 items-center gap-1">{actions}</div>
    </div>
  )
}
