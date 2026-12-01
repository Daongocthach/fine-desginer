import { Check, ChevronsUpDown } from 'lucide-react'
import { useDeferredValue, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/common/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { matchesSearch } from '@/features/settings/utils/search.utils'
import type { Model3DPart, Model3DPartStyle } from '@/features/widgets/types'
import { jointParentOptions } from '@/features/widgets/utils/model-3d.utils'
import { cn } from '@/utils/cn'
import { PropRow } from './InspectorControls'

/** Parts listed at once; typing narrows the rest (CAD assemblies have thousands). */
const MAX_RESULTS = 50

/** Part at a key path (`0/2/1`: child indexes from the top of the tree). */
function partAt(tree: readonly Model3DPart[], key: string): Model3DPart | undefined {
  let list = tree
  let part: Model3DPart | undefined
  for (const index of key.split('/')) {
    part = list[Number(index)]
    if (!part) return undefined
    list = part.children
  }
  return part?.key === key ? part : undefined
}

interface Model3DParentPickerProps {
  label: string
  /** Part whose joint parent is picked. */
  partKey: string
  /** Current parent key; `''` keeps the model tree. */
  value: string
  tree: readonly Model3DPart[]
  parts: Record<string, Model3DPartStyle>
  onChange: (parent: string) => void
}

/**
 * Searchable picker of the part a joint hangs from. The candidates (every
 * part that would not close a loop) are only listed while it is open, and at
 * most `MAX_RESULTS` of them: a plain select renders all of them on every
 * selection, which stalls large CAD models.
 */
export function Model3DParentPicker({ label, partKey, value, tree, parts, onChange }: Model3DParentPickerProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const candidates = useMemo(
    () => (open ? jointParentOptions(tree, partKey, parts) : []),
    [open, parts, partKey, tree],
  )
  const { items, total } = useMemo(() => {
    const found: Model3DPart[] = []
    let count = 0
    for (const part of candidates) {
      if (!matchesSearch(deferredQuery, part.name, part.key)) continue
      count += 1
      if (found.length < MAX_RESULTS) found.push(part)
    }
    return { items: found, total: count }
  }, [candidates, deferredQuery])
  const current = value ? partAt(tree, value) : undefined
  const treeLabel = t('designer.model3d.joint.parentTree')
  const pick = (parent: string) => {
    onChange(parent)
    setOpen(false)
    setQuery('')
  }

  return (
    <PropRow label={label}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label={label}
            className="h-8.5 w-full min-w-0 justify-between border-input/80 bg-field/70 px-2.5 text-xs font-normal"
          >
            <span className="truncate">{value ? `${current?.name ?? value} · ${value}` : treeLabel}</span>
            <ChevronsUpDown size={12} className="shrink-0 opacity-60" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-0" align="end">
          <Command shouldFilter={false} loop label={label}>
            <CommandInput
              value={query}
              onValueChange={setQuery}
              placeholder={t('designer.model3d.joint.parentSearch')}
              className="text-xs"
            />
            <CommandList>
              <CommandEmpty className="py-4 text-center text-xs text-muted-foreground">
                {t('designer.model3d.joint.parentEmpty')}
              </CommandEmpty>
              {!deferredQuery && (
                <CommandItem value="__tree" onSelect={() => pick('')} className="text-xs">
                  <Check size={12} className={cn('shrink-0', value ? 'opacity-0' : 'opacity-100')} />
                  {treeLabel}
                </CommandItem>
              )}
              {items.map((part) => (
                <CommandItem key={part.key} value={part.key} onSelect={() => pick(part.key)} className="text-xs">
                  <Check size={12} className={cn('shrink-0', value === part.key ? 'opacity-100' : 'opacity-0')} />
                  <span className="truncate">{part.name}</span>
                  <span className="ml-auto shrink-0 font-mono text-3xs text-muted-foreground">{part.key}</span>
                </CommandItem>
              ))}
            </CommandList>
            {total > items.length && (
              <p className="border-t border-border px-3 py-1.5 text-3xs text-muted-foreground">
                {t('designer.model3d.joint.parentMore', { count: total - items.length })}
              </p>
            )}
          </Command>
        </PopoverContent>
      </Popover>
    </PropRow>
  )
}
