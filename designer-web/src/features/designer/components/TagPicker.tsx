import { memo, useDeferredValue, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronDown, Search } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Button } from '@/common/components/ui/button'
import { FormField } from '@/common/components/ui/form-field'
import { fieldSurfaceClassName } from '@/common/components/ui/form-field.utils'
import { Input } from '@/common/components/ui/input'
import { cn } from '@/utils/cn'
import { filterTags, tagLabel, type TagOption } from '../utils/tag-picker.utils'

export interface TagPickerProps {
  tags: readonly TagOption[]
  value?: string
  onChange: (tagId: string) => void
  label: string
  disabled?: boolean
  className?: string
}

/**
 * Searchable tag picker for large tag lists (1000+ OPC UA nodes).
 * Unlike Radix Select (which mounts every item even while closed), nothing is
 * mounted while closed and at most TAG_PICKER_MAX_RESULTS rows render while open.
 */
export const TagPicker = memo(function TagPicker({
  tags,
  value,
  onChange,
  label,
  disabled = false,
  className,
}: TagPickerProps) {
  const { t } = useTranslation()
  const triggerId = useId()
  const listRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)

  const selected = useMemo(() => (value ? tags.find((tag) => tag.id === value) : undefined), [tags, value])
  const { items, total } = useMemo(
    () => (open ? filterTags(tags, deferredQuery) : { items: [], total: 0 }),
    [open, tags, deferredQuery],
  )

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) setQuery('')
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

  return (
    <FormField label={label} htmlFor={triggerId} className={className}>
      <DropdownMenu open={open} onOpenChange={handleOpenChange} modal={false}>
        <DropdownMenuTrigger asChild disabled={disabled}>
          <Button
            id={triggerId}
            type="button"
            variant="ghost"
            size="xs"
            className={cn(
              fieldSurfaceClassName,
              'w-full min-w-0 justify-between gap-2 rounded-lg px-2 text-left font-mono font-normal active:scale-100',
              'focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/20',
              'data-[state=open]:border-primary data-[state=open]:ring-[3px] data-[state=open]:ring-primary/20',
            )}
          >
            <span className={cn('truncate', !selected && 'text-muted-foreground')}>
              {selected ? tagLabel(selected) : t('designer.properties.selectTagPlaceholder')}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)] min-w-[16rem] p-1.5">
          {/* Focused before the menu's focus scope mounts, so Radix leaves focus in the search box. */}
          <Input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder={t('designer.properties.searchTagPlaceholder')}
            aria-label={t('designer.properties.searchTagPlaceholder')}
            startIcon={<Search size={13} />}
            className="h-7 rounded-lg text-xs"
          />
          <div ref={listRef} className="mt-1.5 max-h-72 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-2.5 py-2 text-[11px] text-muted-foreground">{t('designer.properties.noMatchingTags')}</p>
            ) : (
              items.map((tag) => (
                <DropdownMenuItem key={tag.id} onSelect={() => onChange(tag.id)} className="justify-between font-mono">
                  <span className="truncate">{tagLabel(tag)}</span>
                  {tag.id === value && <Check className="text-primary" />}
                </DropdownMenuItem>
              ))
            )}
          </div>
          {total > items.length && (
            <p className="border-t border-border px-2.5 pt-1.5 text-[10px] text-muted-foreground">
              {t('designer.properties.tagResultsTruncated', { shown: items.length, total })}
            </p>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </FormField>
  )
})
