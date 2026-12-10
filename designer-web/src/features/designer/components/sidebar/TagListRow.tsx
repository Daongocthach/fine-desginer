import type { DragEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Box, Braces, Hash, MoreHorizontal, ToggleRight, Type } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/common/components/ui/context-menu'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/common/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { SidebarRowAvatar } from '@/common/components/ui/sidebar-panel'
import { sidebarRowClass } from '@/common/components/ui/sidebar-panel.styles'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { formatVariableValue } from '@/features/variables/utils/variable.utils'
import { cn } from '@/utils/cn'
import { formatTypeBadge, normalizeDataType, type TableTagItem } from '../../utils/tag-table-item.utils'
import { TagRowMenu, type TagRowMenuProps } from './TagRowMenu'
import { TagRowTooltipContent } from './TagRowTooltipContent'

export interface TagReading {
  value: unknown
  quality: string
}

export interface TagListRowProps {
  tag: TableTagItem
  used?: boolean
  /** Passive highlight when the currently selected widget(s) on canvas bind to this tag. */
  highlighted?: boolean
  /** Brief stronger highlight right after clicking "Locate in Data tab". */
  flashed?: boolean
  reading?: TagReading
  /** Internal variables get the variable icon; connection tags an icon of their data type. */
  isVariable?: boolean
  /** Shows the connection on the second line (search results mix connections). */
  showSource?: boolean
  /** Picking adds an attach button next to the menu, so the row keeps more room on the right. */
  picking: boolean
  onDragStart: (event: DragEvent<HTMLElement>) => void
  /** Row actions opened via the hover three-dot button and right-click context menu. */
  menu?: Omit<TagRowMenuProps, 'variant'>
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
 * a blue dot on the avatar's bottom-right edge. Actions open via the three-dot
 * button on hover or right-click context menu.
 */
export function TagListRow({
  tag,
  used = false,
  highlighted = false,
  flashed = false,
  reading,
  isVariable = false,
  showSource = false,
  picking,
  onDragStart,
  actions,
  menu,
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
  const Icon = isVariable ? Box : (TYPE_ICON[normalizeDataType(tag.type) as keyof typeof TYPE_ICON] ?? Hash)
  const detail = [tag.unit, isVariable ? undefined : tag.address].filter(Boolean).join(' · ')

  const row = (
    <div className="group/row relative h-full py-0.5">
      <Popover>
        <PopoverTrigger asChild>
          <div
            draggable
            tabIndex={0}
            onDragStart={onDragStart}
            data-tag-row={tag.id}
            className={cn(
              sidebarRowClass(false),
              'flex h-full cursor-grab items-center gap-2.5 pl-2 focus:bg-accent/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
              highlighted && !flashed && 'bg-primary/8 ring-1 ring-inset ring-primary/25',
              flashed && 'bg-primary/15 ring-2 ring-inset ring-primary/60',
              picking ? (menu ? 'pr-[72px]' : 'pr-11') : 'pr-2',
            )}
          >
            <SidebarRowAvatar
              className={isVariable ? 'bg-muted text-muted-foreground' : undefined}
              badge={
                used && (
                  <>
                    <span
                      aria-hidden="true"
                      data-tag-used={tag.id}
                      className="size-2.5 rounded-full bg-primary ring-2 ring-background"
                    />
                    <span className="sr-only">{t('designer.tagUsages.usedBadge')}</span>
                  </>
                )
              }
            >
              <Icon aria-hidden="true" />
            </SidebarRowAvatar>
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-foreground">{shortName}</div>
              <div className="mt-0.5 flex min-w-0 items-center gap-1 text-2xs text-muted-foreground">
                {showSource && (
                  <span data-tag-source className="max-w-[45%] shrink-0 truncate font-medium text-foreground/80">
                    {tag.source} ·
                  </span>
                )}
                <span className="shrink-0">{formatTypeBadge(tag.type)}</span>
                {detail && <span className="min-w-0 truncate">· {detail}</span>}
              </div>
            </div>
            <Badge
              shape="soft"
              variant={live ? 'active' : 'secondary'}
              data-tag-value={tag.id}
              className={cn(
                BADGE_CLASS,
                'block max-w-[38%] shrink-0 truncate font-mono tabular-nums',
                menu &&
                  !picking &&
                  'transition-opacity [@media(hover:hover)]:group-hover/row:opacity-0 [@media(hover:hover)]:group-focus-within/row:opacity-0',
              )}
            >
              {valueText}
            </Badge>
          </div>
        </PopoverTrigger>
        <PopoverContent side="right" align="start" className="w-80 select-text">
          <TagRowTooltipContent tag={tag} reading={reading} />
        </PopoverContent>
      </Popover>
      <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
        {actions}
        {menu && (
          <DropdownMenu>
            <SimpleTooltip content={t('designer.dataTab.tagActions', { name: shortName })}>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label={t('designer.dataTab.tagActions', { name: shortName })}
                  className={cn(
                    'size-6 shrink-0 text-muted-foreground transition-opacity hover:text-foreground focus-visible:opacity-100 data-[state=open]:opacity-100',
                    '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/row:opacity-100 [@media(hover:hover)]:group-focus-within/row:opacity-100',
                  )}
                >
                  <MoreHorizontal size={14} aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
            </SimpleTooltip>
            <DropdownMenuContent align="end" className="w-52 text-xs">
              <TagRowMenu variant="dropdown" {...menu} />
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  )

  if (!menu) return row
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
      <ContextMenuContent className="w-52 text-xs">
        <TagRowMenu variant="context" {...menu} />
      </ContextMenuContent>
    </ContextMenu>
  )
}
