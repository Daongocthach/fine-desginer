import { memo, useDeferredValue, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, Database, Search, X } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { FormField } from '@/common/components/ui/form-field'
import { fieldSurfaceClassName } from '@/common/components/ui/form-field.utils'
import { Input } from '@/common/components/ui/input'
import { TagManagerDialog } from './TagManagerDialog'
import { cn } from '@/utils/cn'
import {
  filterTags,
  getTagTypeCategory,
  TAG_PICKER_MAX_RESULTS,
  type TagOption,
  type TagTypeCategory,
} from '../utils/tag-picker.utils'

export interface TagPickerProps {
  projectId?: string
  tags: readonly TagOption[]
  value?: string
  onChange: (tagId: string) => void
  onClear?: () => void
  label?: string
  placeholder?: string
  disabled?: boolean
  className?: string
  defaultCategory?: TagTypeCategory
  /** Custom trigger (e.g. an "Add" button) in place of the field; the menu is the same. */
  trigger?: ReactNode
  /** Accessible name of the field trigger when no visible `label` is shown. */
  ariaLabel?: string
}

function getBadgeColor(dataType?: string | null): string {
  const cat = getTagTypeCategory(dataType)
  switch (cat) {
    case 'NUMBER':
      return 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300'
    case 'BOOLEAN':
      return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    case 'STRING':
      return 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300'
    default:
      return 'border-border bg-muted/60 text-muted-foreground'
  }
}

/**
 * WebIQ-style searchable Item (Tag) picker for industrial SCADA.
 * Features a composite input trigger (icon + monospace name + data type badge + unbind button + browse button)
 * and a rich "Select Item" dialog with real-time search and data type filter chips.
 */
const LocalTagPicker = memo(function LocalTagPicker({
  tags,
  value,
  onChange,
  onClear,
  label,
  placeholder,
  disabled = false,
  className,
  defaultCategory = 'ALL',
  trigger,
  ariaLabel,
}: TagPickerProps) {
  const { t } = useTranslation()
  const triggerId = useId()
  const listRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<TagTypeCategory>(defaultCategory)
  // Rows shown; grows by one page per "show more", resets when the filter changes.
  const [limit, setLimit] = useState(TAG_PICKER_MAX_RESULTS)
  const deferredQuery = useDeferredValue(query)

  const selected = useMemo(() => (value ? tags.find((tag) => tag.id === value) : undefined), [tags, value])
  const { items, total } = useMemo(
    () => (open ? filterTags(tags, deferredQuery, category, limit) : { items: [], total: 0 }),
    [open, tags, deferredQuery, category, limit],
  )

  const changeQuery = (next: string) => {
    setQuery(next)
    setLimit(TAG_PICKER_MAX_RESULTS)
  }

  const changeCategory = (next: TagTypeCategory) => {
    setCategory(next)
    setLimit(TAG_PICKER_MAX_RESULTS)
  }

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) {
      setQuery('')
      setCategory(defaultCategory)
      setLimit(TAG_PICKER_MAX_RESULTS)
    }
  }

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      listRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
      return
    }
    // Keep typed characters in the search box instead of Radix menu typeahead.
    if (event.key !== 'Escape' && event.key !== 'Tab') event.stopPropagation()
  }

  const content: ReactNode = (
    <DropdownMenu open={open} onOpenChange={handleOpenChange} modal={false}>
      {trigger ? (
        <DropdownMenuTrigger asChild disabled={disabled}>
          {trigger}
        </DropdownMenuTrigger>
      ) : (
        <div
          className={cn(
            fieldSurfaceClassName,
            'group flex h-8 w-full items-center justify-between rounded-lg pl-2 pr-1.5 text-xs transition-colors',
            disabled ? 'cursor-not-allowed opacity-50' : 'hover:border-foreground/30',
            open && 'border-primary ring-[3px] ring-primary/20',
          )}
        >
          {/* Main Trigger: Item name, icon, badge & chevron */}
          <DropdownMenuTrigger asChild disabled={disabled}>
            <Button
              id={triggerId}
              type="button"
              variant="ghost"
              size="xs"
              aria-label={label ? undefined : ariaLabel}
              title={selected ? `${selected.name}${selected.address ? ` · ${selected.address}` : ''}` : undefined}
              disabled={disabled}
              className="h-full min-w-0 flex-1 justify-between gap-1.5 px-0 text-left font-mono font-normal hover:bg-transparent active:scale-100"
            >
              <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
                <Database
                  size={13}
                  className={cn('shrink-0 transition-colors', selected ? 'text-primary' : 'text-muted-foreground/60')}
                />
                {selected ? (
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
                    <span className="truncate text-xs font-semibold text-foreground">{selected.name}</span>
                    {selected.dataType && (
                      <span
                        className={cn(
                          'shrink-0 rounded px-1.5 py-0.5 text-[9px] font-mono font-medium border leading-none',
                          getBadgeColor(selected.dataType),
                        )}
                      >
                        {selected.dataType}
                      </span>
                    )}
                  </div>
                ) : value ? (
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
                    <span className="truncate text-xs font-medium text-amber-600 dark:text-amber-400">{value}</span>
                    <span className="shrink-0 rounded border border-amber-500/30 bg-amber-500/10 px-1 py-0.2 text-[9px] text-amber-600 dark:text-amber-400">
                      ID
                    </span>
                  </div>
                ) : (
                  <span className="truncate text-xs italic text-muted-foreground/70">
                    {placeholder ?? t('designer.properties.selectItemPlaceholder')}
                  </span>
                )}
              </div>

              <ChevronDown size={13} className="shrink-0 text-muted-foreground/70 ml-1" />
            </Button>
          </DropdownMenuTrigger>

          {/* Right Actions: Unbind button */}
          {value && onClear && !disabled && (
            <div className="flex shrink-0 items-center pl-1">
              <div className="h-3.5 w-px bg-border/60 mx-1" />
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={(e) => {
                  e.stopPropagation()
                  e.preventDefault()
                  onClear()
                }}
                title={t('designer.properties.unbindTag')}
                aria-label={t('designer.properties.unbindTag')}
                className="h-5.5 w-5.5 rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
              >
                <X size={12} />
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Rich WebIQ "Select Item" Dialog Content */}
      <DropdownMenuContent
        align="start"
        sideOffset={4}
        className="w-[340px] max-w-[95vw] p-2.5 rounded-xl shadow-lg border-border/80 bg-popover"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-1.5 border-b border-border/60">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Database size={13} className="text-primary" />
            <span>{t('designer.properties.selectItemTitle')}</span>
          </div>
          <Badge variant="secondary" size="sm" className="h-4.5 px-1.5 text-[10px] font-mono">
            {t('designer.properties.itemsCount', { count: total })}
          </Badge>
        </div>

        {/* Category Filter Pills (WebIQ style) */}
        <div className="flex items-center gap-1 pt-2 pb-1">
          {(['ALL', 'NUMBER', 'BOOLEAN', 'STRING'] as const).map((cat) => {
            const isSelected = category === cat
            return (
              <Button
                key={cat}
                type="button"
                variant={isSelected ? 'default' : 'ghost'}
                size="xs"
                onClick={() => changeCategory(cat)}
                className={cn(
                  'h-5.5 rounded-md px-2 text-[10px] font-medium transition-colors',
                  isSelected
                    ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted',
                )}
              >
                {cat === 'ALL'
                  ? t('designer.properties.filterAll')
                  : cat === 'NUMBER'
                    ? t('designer.properties.filterNumber')
                    : cat === 'BOOLEAN'
                      ? t('designer.properties.filterBoolean')
                      : t('designer.properties.filterString')}
              </Button>
            )
          })}
        </div>

        {/* Search box with clear button */}
        <div className="relative pt-1">
          <Input
            autoFocus
            value={query}
            onChange={(event) => changeQuery(event.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder={t('designer.properties.searchTagPlaceholder')}
            aria-label={t('designer.properties.searchTagPlaceholder')}
            startIcon={<Search size={13} />}
            className="h-7 rounded-lg text-xs pr-7"
          />
          {query && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => changeQuery('')}
              aria-label={t('common.clearSearch')}
              className="absolute right-1 top-2 h-5 w-5 text-muted-foreground hover:text-foreground"
            >
              <X size={12} />
            </Button>
          )}
        </div>

        {/* Items list */}
        <div ref={listRef} className="mt-2 max-h-64 overflow-y-auto space-y-0.5 pr-0.5">
          {items.length === 0 ? (
            <div className="py-6 px-2 text-center">
              <p className="text-xs font-medium text-foreground">{t('designer.properties.noMatchingTags')}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">{t('designer.properties.noMatchingTagsHint')}</p>
            </div>
          ) : (
            items.map((tag) => {
              const isSelected = tag.id === value
              return (
                <DropdownMenuItem
                  key={tag.id}
                  onSelect={() => onChange(tag.id)}
                  className={cn(
                    'group flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 cursor-pointer text-xs font-mono transition-colors',
                    isSelected && 'bg-primary/10 text-primary font-medium dark:bg-primary/20',
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      className={cn(
                        'h-1.5 w-1.5 shrink-0 rounded-full',
                        isSelected ? 'bg-primary' : 'bg-muted-foreground/40 group-hover:bg-primary/70',
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate font-medium text-foreground group-hover:text-primary transition-colors">
                          {tag.name}
                        </span>
                        {tag.dataType && (
                          <span
                            className={cn(
                              'shrink-0 rounded px-1 py-0.2 text-[9px] font-mono border leading-none',
                              getBadgeColor(tag.dataType),
                            )}
                          >
                            {tag.dataType}
                          </span>
                        )}
                      </div>
                      {tag.address && (
                        <div className="truncate text-[10px] text-muted-foreground/75 mt-0.5">{tag.address}</div>
                      )}
                    </div>
                  </div>
                  {isSelected && <Check size={14} className="shrink-0 text-primary" />}
                </DropdownMenuItem>
              )
            })
          )}
        </div>

        {/* Footer with truncation notice */}
        {total > items.length && (
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/60 pt-1.5 text-[10px] text-muted-foreground">
            <span>{t('designer.properties.tagResultsTruncated', { shown: items.length, total })}</span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="h-6 shrink-0 rounded-md px-2 text-[10px]"
              onClick={() => setLimit((current) => current + TAG_PICKER_MAX_RESULTS)}
            >
              {t('designer.properties.showMoreTags', { count: Math.min(TAG_PICKER_MAX_RESULTS, total - items.length) })}
            </Button>
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )

  if (label) {
    return (
      <FormField label={label} htmlFor={triggerId} className={className}>
        {content}
      </FormField>
    )
  }

  return <div className={className}>{content}</div>
})

export const TagPicker = memo(function TagPicker(props: TagPickerProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  if (!props.projectId) return <LocalTagPicker {...props} />
  const selected = props.tags.find((tag) => tag.id === props.value)
  return (
    <div className={props.className}>
      {props.label && <span className="mb-1 block text-[10px] text-muted-foreground">{props.label}</span>}
      <span onClick={() => !props.disabled && setOpen(true)}>
        {props.trigger ?? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 w-full justify-between gap-2 text-xs"
            disabled={props.disabled}
            aria-label={props.ariaLabel ?? props.label}
          >
            <span className="truncate">
              {selected?.name ?? props.value ?? props.placeholder ?? t('designer.properties.bindingTag')}
            </span>
            <span className="shrink-0 text-primary">{t(props.value ? 'tagManager.change' : 'tagManager.attach')}</span>
          </Button>
        )}
      </span>
      {props.onClear && props.value && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={t('common.clear')}
          disabled={props.disabled}
          onClick={props.onClear}
        >
          <X size={12} />
        </Button>
      )}
      <TagManagerDialog
        projectId={props.projectId}
        open={open}
        onOpenChange={setOpen}
        attachedTagIds={props.value ? [props.value] : []}
        onPickTag={(tag) => {
          props.onChange(tag.id)
          setOpen(false)
        }}
      />
    </div>
  )
})
