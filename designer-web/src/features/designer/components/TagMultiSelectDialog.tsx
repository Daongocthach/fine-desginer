import { useDeferredValue, useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Search } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Checkbox } from '@/common/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { filterTags, TAG_PICKER_MAX_RESULTS, type TagOption } from '../utils/tag-picker.utils'

/** Tag shape the dialog lists (designer tags and API tags). */
export type MultiSelectTag = TagOption & { unit?: string | null }

interface TagMultiSelectDialogProps<T extends MultiSelectTag> {
  open: boolean
  onOpenChange: (open: boolean) => void
  tags: readonly T[]
  /** Most tags that can be picked (e.g. the rows still free in a table). */
  max: number
  title: string
  description?: string
  confirmLabel: (count: number) => string
  onConfirm: (tags: T[]) => void
}

/** Picks several tags at once (search, "select all shown"), in the order they are listed. */
export function TagMultiSelectDialog<T extends MultiSelectTag>({
  open,
  onOpenChange,
  ...props
}: TagMultiSelectDialogProps<T>) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-xl flex-col gap-3">
        {/* Remounted on every open: the selection starts empty. */}
        {open && <TagMultiSelectBody {...props} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function TagMultiSelectBody<T extends MultiSelectTag>({
  tags,
  max,
  title,
  description,
  confirmLabel,
  onConfirm,
  onClose,
}: Omit<TagMultiSelectDialogProps<T>, 'open' | 'onOpenChange'> & { onClose: () => void }) {
  const { t } = useTranslation()
  const listId = useId()
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(TAG_PICKER_MAX_RESULTS)
  const [selected, setSelected] = useState<string[]>([])
  const deferredQuery = useDeferredValue(query)
  const { items, total } = useMemo(() => filterTags(tags, deferredQuery, 'ALL', limit), [tags, deferredQuery, limit])
  const selectedSet = new Set(selected)
  const full = selected.length >= max
  const shownSelected = items.filter((tag) => selectedSet.has(tag.id)).length
  const allShown = items.length > 0 && shownSelected === items.length

  const toggle = (id: string, checked: boolean) =>
    setSelected((current) =>
      checked
        ? current.includes(id) || current.length >= max
          ? current
          : [...current, id]
        : current.filter((item) => item !== id),
    )

  const toggleShown = (checked: boolean) =>
    setSelected((current) => {
      if (!checked) {
        const shown = new Set(items.map((tag) => tag.id))
        return current.filter((id) => !shown.has(id))
      }
      const next = [...current]
      for (const tag of items) {
        if (next.length >= max) break
        if (!next.includes(tag.id)) next.push(tag.id)
      }
      return next
    })

  const confirm = () => {
    const byId = new Map(tags.map((tag) => [tag.id, tag]))
    onConfirm(selected.map((id) => byId.get(id)).filter((tag): tag is T => Boolean(tag)))
    onClose()
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-base">{title}</DialogTitle>
        {description && <DialogDescription className="sr-only">{description}</DialogDescription>}
      </DialogHeader>
      <Input
        autoFocus
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setLimit(TAG_PICKER_MAX_RESULTS)
        }}
        placeholder={t('designer.properties.searchTagPlaceholder')}
        aria-label={t('designer.properties.searchTagPlaceholder')}
        aria-controls={listId}
        startIcon={<Search size={13} />}
        className="text-xs"
      />
      <div className="flex items-center justify-between gap-2 text-2xs text-muted-foreground">
        <Label className="flex cursor-pointer items-center gap-2 text-2xs font-normal text-inherit">
          <Checkbox
            checked={allShown ? true : shownSelected > 0 ? 'indeterminate' : false}
            disabled={items.length === 0}
            onCheckedChange={(value) => toggleShown(value === true)}
          />
          {t('designer.tagMultiSelect.selectShown', { count: items.length })}
        </Label>
        <span role="status">{t('designer.tagMultiSelect.selected', { count: selected.length, max })}</span>
      </div>
      <div
        id={listId}
        role="group"
        aria-label={title}
        className="min-h-40 flex-1 overflow-y-auto rounded-lg border border-border p-1"
      >
        {items.length === 0 ? (
          <p className="py-8 text-center text-xs text-muted-foreground">{t('designer.properties.noMatchingTags')}</p>
        ) : (
          items.map((tag) => {
            const checked = selectedSet.has(tag.id)
            return (
              <Label
                key={tag.id}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-normal text-inherit hover:bg-accent/60"
              >
                <Checkbox
                  checked={checked}
                  disabled={!checked && full}
                  onCheckedChange={(value) => toggle(tag.id, value === true)}
                />
                <span className="min-w-0 flex-1 truncate font-mono font-medium text-foreground">{tag.name}</span>
                {tag.unit && <span className="shrink-0 text-3xs text-muted-foreground">{tag.unit}</span>}
                {tag.dataType && (
                  <span className="shrink-0 rounded border border-border px-1 font-mono text-3xs text-muted-foreground">
                    {tag.dataType}
                  </span>
                )}
              </Label>
            )
          })
        )}
        {total > items.length && (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="mt-1 w-full text-2xs"
            onClick={() => setLimit((current) => current + TAG_PICKER_MAX_RESULTS)}
          >
            {t('designer.properties.showMoreTags', { count: Math.min(TAG_PICKER_MAX_RESULTS, total - items.length) })}
          </Button>
        )}
      </div>
      {full && <p className="text-2xs text-warning">{t('designer.tagMultiSelect.limit', { max })}</p>}
      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button type="button" disabled={selected.length === 0} onClick={confirm}>
          {confirmLabel(selected.length)}
        </Button>
      </DialogFooter>
    </>
  )
}
