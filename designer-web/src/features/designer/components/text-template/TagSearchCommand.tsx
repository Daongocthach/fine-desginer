import { Check, Loader2, TriangleAlert } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/common/components/ui/command'
import { TAG_PICKER_MAX_RESULTS, type TagOption } from '../../utils/tag-picker.utils'
import { searchTemplateTags } from '../../utils/text-template-field.utils'

interface TagSearchCommandProps {
  tags: readonly TagOption[]
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  selectedTagId?: string
  onSelect: (tag: TagOption) => void
}

/**
 * Searchable tag list (name or address, case and Vietnamese diacritics
 * insensitive) with arrow keys, Enter and a capped, scrolling result list.
 */
export function TagSearchCommand({ tags, loading, error, onRetry, selectedTagId, onSelect }: TagSearchCommandProps) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  // Rows shown; grows by one page per "show more", resets on a new query.
  const [limit, setLimit] = useState(TAG_PICKER_MAX_RESULTS)
  const deferredQuery = useDeferredValue(query)
  const { items, total } = useMemo(() => searchTemplateTags(tags, deferredQuery, limit), [deferredQuery, limit, tags])
  const changeQuery = (next: string) => {
    setQuery(next)
    setLimit(TAG_PICKER_MAX_RESULTS)
  }
  return (
    <Command shouldFilter={false} loop label={t('designer.textTemplate.searchTagsLabel')} className="gap-2">
      <CommandInput
        // Opened on purpose (click, Alt+Enter, + Variable): searching starts at once.
        autoFocus
        value={query}
        onValueChange={changeQuery}
        placeholder={t('designer.textTemplate.searchTags')}
        aria-label={t('designer.textTemplate.searchTagsLabel')}
      />
      {loading ? (
        <p className="flex items-center gap-2 px-2 py-4 text-muted-foreground" role="status">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          {t('designer.textTemplate.loadingTags')}
        </p>
      ) : error ? (
        <div className="flex flex-col items-start gap-2 px-1 py-2" role="alert">
          <p className="flex items-center gap-1.5 text-destructive">
            <TriangleAlert className="size-4" aria-hidden="true" />
            {error}
          </p>
          {onRetry && (
            <Button type="button" variant="outline" size="xs" onClick={onRetry}>
              {t('designer.textTemplate.retry')}
            </Button>
          )}
        </div>
      ) : (
        <CommandList className="max-h-56">
          <CommandEmpty>
            {tags.length === 0 ? t('designer.textTemplate.noProjectTags') : t('designer.textTemplate.noTags')}
          </CommandEmpty>
          {items.map((tag) => {
            const selected = tag.id === selectedTagId
            return (
              <CommandItem key={tag.id} value={tag.id} onSelect={() => onSelect(tag)} aria-current={selected}>
                <Check
                  className={selected ? 'mt-0.5 text-primary' : 'mt-0.5 opacity-0'}
                  aria-label={selected ? t('designer.textTemplate.linked') : undefined}
                  aria-hidden={selected ? undefined : true}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{tag.name}</span>
                  {tag.address && (
                    <span className="truncate font-mono text-[11px] text-muted-foreground">{tag.address}</span>
                  )}
                </span>
                {tag.dataType && (
                  <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                    {tag.dataType}
                  </span>
                )}
              </CommandItem>
            )
          })}
          {total > items.length && (
            <div className="flex items-center justify-between gap-2 px-2 py-1.5 text-[11px] text-muted-foreground">
              <span>{t('designer.textTemplate.moreResults', { shown: items.length, total })}</span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="shrink-0"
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
