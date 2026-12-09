import type { DragEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Braces, Hash, ToggleRight, Type, Variable } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { SidebarRowAvatar } from '@/common/components/ui/sidebar-panel'
import { sidebarRowClass } from '@/common/components/ui/sidebar-panel.styles'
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
  /** Internal variables get the variable icon; connection tags an icon of their data type. */
  isVariable?: boolean
  /** Picking adds an attach button next to the menu, so the row keeps more room on the right. */
  picking: boolean
  onDragStart: (event: DragEvent<HTMLElement>) => void
  /** Row details and actions, shown in the hover card. */
  tooltipActions?: ReactNode
  actions: ReactNode
}

const BADGE_CLASS = 'shrink-0 px-1.5 py-0 text-2xs leading-[18px]'

/** Avatar icon of each data type. */
const TYPE_ICON = {
  bool: ToggleRight,
  int: Hash,
  float: Hash,
  string: Type,
  json: Braces,
} as const

/**
 * One row of the variable explorer, laid out like a Zalo conversation: a round
 * avatar (variable or data-type icon), the name in bold with the live value on
 * the right, and the data type and address on the second line. A used tag gets
 * a blue dot at the end of the second line. Details and actions live in the hover card.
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
  const Icon = isVariable ? Variable : (TYPE_ICON[normalizeDataType(tag.type) as keyof typeof TYPE_ICON] ?? Hash)
  const detail = [tag.unit, isVariable ? undefined : tag.address].filter(Boolean).join(' · ')

  return (
    <div className="group/row relative h-full py-0.5">
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            draggable
            tabIndex={0}
            onDragStart={onDragStart}
            data-tag-row={tag.id}
            className={cn(
              sidebarRowClass(false),
              'flex h-full cursor-grab items-center gap-2.5 pl-2 focus:bg-accent/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
              picking ? 'pr-10' : 'pr-2',
            )}
          >
            <SidebarRowAvatar className={isVariable ? 'bg-muted text-muted-foreground' : undefined}>
              <Icon aria-hidden="true" />
            </SidebarRowAvatar>
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-2">
                <span className="min-w-0 truncate text-sm font-medium text-foreground">{shortName}</span>
                <Badge
                  shape="soft"
                  variant={live ? 'active' : 'secondary'}
                  data-tag-value={tag.id}
                  className={cn(BADGE_CLASS, 'ml-auto block max-w-[45%] truncate font-mono tabular-nums')}
                >
                  {valueText}
                </Badge>
              </div>
              <div className="mt-0.5 flex min-w-0 items-center gap-1 text-2xs text-muted-foreground">
                <span className="shrink-0">{formatTypeBadge(tag.type)}</span>
                {detail && <span className="min-w-0 truncate">· {detail}</span>}
                {used && (
                  <>
                    <span
                      aria-hidden="true"
                      data-tag-used={tag.id}
                      className="ml-auto size-2 shrink-0 rounded-full bg-primary"
                    />
                    <span className="sr-only">{t('designer.tagUsages.usedBadge')}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </TooltipTrigger>
        <TooltipContent side="right" align="start" className="w-56 max-w-sm bg-popover p-1 text-popover-foreground">
          {tooltipActions}
        </TooltipContent>
      </Tooltip>
      <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center gap-1">{actions}</div>
    </div>
  )
}
