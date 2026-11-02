import { Check, Database, Hash, ToggleLeft, TriangleAlert, Type } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, type BadgeProps } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/common/components/ui/command'
import { Spinner } from '@/common/components/ui/spinner'
import { cn } from '@/utils/cn'
import {
  getTagTypeCategory,
  TAG_PICKER_MAX_RESULTS,
  type TagOption,
  type TagTypeCategory,
} from '../../utils/tag-picker.utils'
import { searchTemplateTags } from '../../utils/text-template-field.utils'

interface TagSearchCommandProps {
  tags: readonly TagOption[]
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  selectedTagId?: string
  onSelect: (tag: TagOption) => void
}

function getDataTypeBadge(dataType?: string | null): {
  variant: NonNullable<BadgeProps['variant']>
  className?: string
  icon: typeof Database
} {
  const category = getTagTypeCategory(dataType)
  switch (category) {
    case 'NUMBER':
      return { variant: 'info', icon: Hash }
    case 'BOOLEAN':
      return { variant: 'active', icon: ToggleLeft }
    case 'STRING':
      return { variant: 'outline', className: 'border-primary/25 bg-primary/10 text-primary', icon: Type }
    default:
      return { variant: 'secondary', className: 'text-muted-foreground', icon: Database }
  }
}

/**
 * Searchable tag list (name or address, case and Vietnamese diacritics
 * insensitive) with arrow keys, Enter and a capped, scrolling result list.
 * Styled with industrial SCADA aesthetic and clean data-type badges.
 */
export function TagSearchCommand({ tags, loading, error, onRetry, selectedTagId, onSelect }: TagSearchCommandProps) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<TagTypeCategory>('ALL')
  // Rows shown; grows by one page per "show more", resets on a new query.
  const [limit, setLimit] = useState(TAG_PICKER_MAX_RESULTS)
  const deferredQuery = useDeferredValue(query)

  // Filter by category first if not ALL
  const filteredTags = useMemo(() => {
    if (category === 'ALL') return tags
    return tags.filter((tag) => getTagTypeCategory(tag.dataType) === category)
  }, [category, tags])

  const { items, total } = useMemo(
    () => searchTemplateTags(filteredTags, deferredQuery, limit),
    [deferredQuery, filteredTags, limit],
  )

  const changeQuery = (next: string) => {
    setQuery(next)
    setLimit(TAG_PICKER_MAX_RESULTS)
  }

  const changeCategory = (cat: TagTypeCategory) => {
    setCategory(cat)
    setLimit(TAG_PICKER_MAX_RESULTS)
  }

  return (
    <Command shouldFilter={false} loop label={t('designer.textTemplate.searchTagsLabel')} className="gap-2.5">
      {/* Header bar */}
      <div className="flex items-center justify-between border-b border-border/60 pb-2">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary ">
            <Database size={15} />
          </div>
          <div>
            <h4 className="text-xs font-semibold text-foreground">{t('designer.textTemplate.chooseTag')}</h4>
            <p className="text-3xs text-muted-foreground">{t('designer.textTemplate.searchTagsPrompt')}</p>
          </div>
        </div>
        {tags.length > 0 && (
          <Badge variant="secondary" shape="pill" size="sm" className="px-2 py-0.5 text-muted-foreground tabular-nums">
            {items.length}/{total}
          </Badge>
        )}
      </div>

      {/* Search Input */}
      <div className="relative">
        <CommandInput
          autoFocus
          value={query}
          onValueChange={changeQuery}
          placeholder={t('designer.textTemplate.searchTags')}
          aria-label={t('designer.textTemplate.searchTagsLabel')}
          className="h-8 text-xs"
        />
      </div>

      {/* Quick category filter chips */}
      {tags.length > 0 && !loading && !error && (
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {(
            [
              { id: 'ALL', label: t('common.all') },
              { id: 'NUMBER', label: t('designer.properties.filterNumber') },
              { id: 'BOOLEAN', label: t('designer.properties.filterBoolean') },
              { id: 'STRING', label: t('designer.properties.filterString') },
            ] as const
          ).map((chip) => {
            const active = category === chip.id
            return (
              <Button
                key={chip.id}
                type="button"
                variant={null}
                size={null}
                onClick={() => changeCategory(chip.id)}
                className={cn(
                  'h-auto rounded-full px-2 py-0.5 text-3xs font-medium transition-colors shrink-0',
                  active
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'bg-muted/70 text-muted-foreground hover:bg-accent hover:text-foreground',
                )}
              >
                {chip.label}
              </Button>
            )
          })}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground text-xs" role="status">
          <Spinner className="size-4 text-primary" />
          <span>{t('designer.textTemplate.loadingTags')}</span>
        </div>
      ) : error ? (
        <div
          className="flex flex-col items-center justify-center gap-2.5 rounded-lg border border-destructive/20 bg-destructive/5 p-4 text-center"
          role="alert"
        >
          <div className="flex items-center gap-1.5 text-xs font-medium text-destructive">
            <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          {onRetry && (
            <Button type="button" variant="outline" size="xs" onClick={onRetry} className="h-7 text-xs">
              {t('designer.textTemplate.retry')}
            </Button>
          )}
        </div>
      ) : (
        <CommandList className="max-h-60 overflow-y-auto space-y-0.5 pr-0.5">
          <CommandEmpty>
            <div className="py-6 text-center text-xs text-muted-foreground">
              {tags.length === 0 ? t('designer.textTemplate.noProjectTags') : t('designer.textTemplate.noTags')}
            </div>
          </CommandEmpty>
          {items.map((tag) => {
            const selected = tag.id === selectedTagId
            const badge = getDataTypeBadge(tag.dataType)
            const BadgeIcon = badge.icon
            return (
              <CommandItem
                key={tag.id}
                value={tag.id}
                onSelect={() => onSelect(tag)}
                aria-current={selected}
                className={cn(
                  'group flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-1.5 cursor-pointer transition-colors',
                  selected ? 'bg-primary/10 text-foreground font-medium' : 'hover:bg-accent/60 text-foreground',
                )}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs transition-colors',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-muted-foreground/30 text-transparent group-hover:border-primary/50 group-hover:text-muted-foreground/30',
                    )}
                  >
                    <Check size={12} className={selected ? 'opacity-100' : 'opacity-0'} />
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="truncate text-xs font-medium text-foreground group-hover:text-primary transition-colors">
                      {tag.name}
                    </span>
                    {tag.address && (
                      <span className="truncate font-mono text-3xs text-muted-foreground">{tag.address}</span>
                    )}
                  </div>
                </div>
                {tag.dataType && (
                  <Badge
                    variant={badge.variant}
                    size="sm"
                    className={cn('shrink-0 gap-1 rounded-md py-0.5 font-mono tracking-tight', badge.className)}
                  >
                    <BadgeIcon size={10} className="shrink-0" />
                    <span>{tag.dataType}</span>
                  </Badge>
                )}
              </CommandItem>
            )
          })}
          {total > items.length && (
            <div className="flex items-center justify-between gap-2 pt-2 pb-1 px-1 border-t border-border/40 text-2xs text-muted-foreground">
              <span>{t('designer.textTemplate.moreResults', { shown: items.length, total })}</span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="h-6 text-2xs font-medium shrink-0 text-primary hover:text-primary"
                onClick={() => setLimit((current) => current + TAG_PICKER_MAX_RESULTS)}
              >
                {t('designer.properties.showMoreTags', {
                  count: Math.min(TAG_PICKER_MAX_RESULTS, total - items.length),
                })}
              </Button>
            </div>
          )}
        </CommandList>
      )}
    </Command>
  )
}
