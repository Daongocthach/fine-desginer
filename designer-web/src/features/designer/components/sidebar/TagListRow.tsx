import type { DragEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Variable } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/common/components/ui/tooltip'
import { formatVariableValue } from '@/features/variables/utils/variable.utils'
import { cn } from '@/utils/cn'
import { formatTypeBadge, normalizeDataType, type TableTagItem } from '../../utils/tag-table-item.utils'

export interface TagReading {
  value: unknown
  quality: string
}

export interface TagListRowProps {
  tag: TableTagItem
  used?: boolean
  reading?: TagReading
  /** Internal variables show their data type as a badge; connection tags show their live value as one. */
  isVariable?: boolean
  /** Picking adds an attach button next to the menu, so the row keeps more room on the right. */
  picking: boolean
  onDragStart: (event: DragEvent<HTMLElement>) => void
  /** Row details and actions, shown in the hover card. */
  tooltipActions?: ReactNode
  actions: ReactNode
}

const BADGE_CLASS = 'shrink-0 px-1.5 py-0 text-2xs leading-[18px]'

/** Badge colour of each data type. */
const TYPE_VARIANT = {
  string: 'active',
  bool: 'secondary',
  int: 'info',
  float: 'info',
  json: 'violet',
} as const

/**
 * One row of the variable explorer: an icon (internal variables only), the name and, on the right, the live value and
 * (for internal variables) the data type. Details and actions live in the hover card.
 * A used tag gets a dot in the left padding.
 */
export function TagListRow({
  tag,
  used = false,
  reading,
  isVariable = false,
  picking,
  onDragStart,
  actions,
  tooltipActions,
}: TagListRowProps) {
  const { t } = useTranslation()
  const hasValue = Boolean(reading) && !/^bad/i.test(reading!.quality) && reading!.value !== undefined
  const valueText = hasValue ? formatVariableValue(reading!.value, 120) : '—'
  const value = hasValue ? reading!.value : undefined
  const live = hasValue && value !== null && value !== false
  // Connection tags are often named `<connection>.<path>`; the group header already shows the connection.
  const prefix = `${tag.source}.`
  const shortName =
    tag.name.startsWith(prefix) && tag.name.length > prefix.length ? tag.name.slice(prefix.length) : tag.name
  const typeVariant = TYPE_VARIANT[normalizeDataType(tag.type) as keyof typeof TYPE_VARIANT] ?? 'secondary'

  return (
    <div className="group/row relative h-full">
      {used && (
        <span
          aria-hidden="true"
          data-tag-used={tag.id}
          className="absolute top-1/2 left-3 size-1.5 -translate-y-1/2 rounded-full bg-primary"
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
              'ml-6 flex h-full cursor-grab items-center gap-2 rounded-md pl-2 text-xs transition-colors hover:bg-accent/60 focus:bg-accent/60 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
              picking ? 'pr-10' : 'pr-1.5',
            )}
          >
            {isVariable && <Variable className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
            <span className="min-w-0 truncate text-foreground">{shortName}</span>
            {used && <span className="sr-only">{t('designer.tagUsages.usedBadge')}</span>}
            {isVariable ? (
              <>
                <span
                  data-tag-value={tag.id}
                  className={cn(
                    'ml-auto max-w-[30%] shrink truncate text-right font-mono text-2xs tabular-nums',
                    hasValue ? 'text-muted-foreground' : 'text-muted-foreground/40',
                  )}
                >
                  {valueText}
                </span>
                <Badge shape="soft" variant={typeVariant} className={BADGE_CLASS}>
                  {formatTypeBadge(tag.type)}
                </Badge>
              </>
            ) : (
              <Badge
                shape="soft"
                variant={live ? 'active' : 'secondary'}
                data-tag-value={tag.id}
                className={cn(BADGE_CLASS, 'ml-auto block max-w-[45%] truncate font-mono tabular-nums')}
              >
                {valueText}
              </Badge>
            )}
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
