import type { DragEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { MoreHorizontal } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from '@/common/components/ui/context-menu'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/common/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { sidebarRowClass } from '@/common/components/ui/sidebar-panel.styles'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { formatVariableValue } from '@/features/variables/utils/variable.utils'
import { cn } from '@/utils/cn'
import { formatTypeBadge, tagShortName, type TableTagItem } from '../../utils/tag-table-item.utils'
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
  /** Name shown instead of the tag name (its leaf name inside a folder). */
  label?: string
  /** Indent level: 1 inside a folder. */
  depth?: 0 | 1
  /** Shows the connection after the name (search results mix connections). */
  showSource?: boolean
  /** Picking adds an attach button next to the menu, so the row keeps more room on the right. */
  picking: boolean
  onDragStart: (event: DragEvent<HTMLElement>) => void
  /** Row actions opened via the hover three-dot button and right-click context menu. */
  menu?: Omit<TagRowMenuProps, 'variant'>
  actions: ReactNode
}

const BADGE_CLASS = 'shrink-0 px-1.5 py-0 text-2xs leading-[18px]'

/** The value (or unit) makes room for the three-dot button on hover. */
const HIDE_ON_HOVER =
  'transition-opacity [@media(hover:hover)]:group-hover/row:opacity-0 [@media(hover:hover)]:group-focus-within/row:opacity-0'

/**
 * One row of the variable explorer, a single compact line like a tag browser:
 * a blue dot when a screen uses the tag (grey otherwise), the name, and on the right the live
 * value once there is a reading (the unit before that). Details
 * open on click; actions via the three-dot button on hover or right-click.
 */
export function TagListRow({
  tag,
  used = false,
  highlighted = false,
  flashed = false,
  reading,
  label,
  depth = 0,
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
  const shortName = label ?? tagShortName(tag.name, tag.source)

  const row = (
    <div className="group/row relative h-full">
      {/* Guide line from the folder down its tags. */}
      {depth === 1 && <span aria-hidden="true" className="absolute inset-y-0 left-[15px] w-px bg-border" />}
      <Popover>
        <PopoverTrigger asChild>
          <div
            draggable
            tabIndex={0}
            onDragStart={onDragStart}
            data-tag-row={tag.id}
            className={cn(
              sidebarRowClass(false),
              'flex h-full cursor-grab items-center gap-2 rounded-md focus:bg-accent/70 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
              // Inside a folder the dot sits under the folder name.
              depth === 1 ? 'pl-[30px]' : 'pl-2',
              highlighted && !flashed && 'bg-primary/8 ring-1 ring-inset ring-primary/25',
              flashed && 'bg-primary/15 ring-2 ring-inset ring-primary/60',
              picking ? (menu ? 'pr-[72px]' : 'pr-11') : 'pr-2',
            )}
          >
            {/* Leading column, shared with the carets of folders and groups: blue when used on a screen, grey when not. */}
            <span className="flex w-3.5 shrink-0 justify-center">
              <span
                aria-hidden="true"
                data-tag-used={used ? tag.id : undefined}
                className={cn('size-1.5 rounded-full', used ? 'bg-primary' : 'bg-muted-foreground/30')}
              />
            </span>
            {used && <span className="sr-only">{t('designer.tagUsages.usedBadge')}</span>}
            <span className="sr-only">{formatTypeBadge(tag.type)}</span>
            <span className="min-w-0 flex-1 truncate text-sm text-foreground">
              {shortName}
              {showSource && (
                <span data-tag-source className="text-2xs text-muted-foreground">
                  {' · '}
                  {tag.source}
                </span>
              )}
            </span>
            {reading ? (
              <Badge
                shape="soft"
                variant={live ? 'active' : 'secondary'}
                data-tag-value={tag.id}
                className={cn(
                  BADGE_CLASS,
                  'block max-w-[40%] shrink-0 truncate font-mono tabular-nums',
                  menu && !picking && HIDE_ON_HOVER,
                )}
              >
                {valueText}
              </Badge>
            ) : (
              tag.unit && (
                <span className={cn('shrink-0 text-2xs text-muted-foreground', menu && !picking && HIDE_ON_HOVER)}>
                  {tag.unit}
                </span>
              )
            )}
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
