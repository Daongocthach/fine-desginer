import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link2, Sparkles } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/common/components/ui/table'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { matchSlotTags, suggestSlotPrefixes, type TemplateSlot } from '../utils/symbol.utils'
import type { TagOption } from '../utils/tag-picker.utils'
import { TagPicker } from './TagPicker'

const SLOT_HEAD_CLASS = 'h-auto px-3 py-2 text-2xs font-medium normal-case tracking-normal'

export interface TemplateBindingRequest {
  /** Template or component name shown in the title. */
  name: string
  slots: TemplateSlot[]
  /** Prefix filled in first (a saved component: the one it was saved with). */
  slotPrefix: string
}

interface TemplateBindingDialogProps {
  request: TemplateBindingRequest | null
  tags: readonly TagOption[]
  onCancel: () => void
  /**
   * `slotTags` has every slot: its tag id, or `''` when it stays unbound.
   * `null` inserts the template as it is (no slot is changed).
   */
  onConfirm: (slotTags: Record<string, string> | null) => void
}

/**
 * Binds the tags of a template on insert: the user enters the tag prefix of
 * the device (`P101_`) and every slot gets the tag named prefix + suffix;
 * single rows can still be changed with the tag picker.
 */
export function TemplateBindingDialog({ request, tags, onCancel, onConfirm }: TemplateBindingDialogProps) {
  return (
    <Dialog open={Boolean(request)} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="flex max-h-[calc(100dvh-32px)] w-[min(760px,calc(100vw-32px))] max-w-none flex-col gap-4">
        {request && (
          <TemplateBindingForm
            key={`${request.name}:${request.slots.map((slot) => slot.key).join('|')}`}
            request={request}
            tags={tags}
            onCancel={onCancel}
            onConfirm={onConfirm}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function TemplateBindingForm({
  request,
  tags,
  onCancel,
  onConfirm,
}: Omit<TemplateBindingDialogProps, 'request'> & { request: TemplateBindingRequest }) {
  const { t } = useTranslation()
  const { slots } = request
  const [prefix, setPrefix] = useState(request.slotPrefix)
  // Rows changed by hand for the current prefix; '' clears a row.
  const [overrides, setOverrides] = useState<Record<string, string>>({})
  const suggestions = useMemo(() => suggestSlotPrefixes(slots, tags), [slots, tags])
  const auto = useMemo(() => matchSlotTags(slots, tags, prefix), [slots, tags, prefix])
  const effective = useMemo(() => {
    const result: Record<string, string> = {}
    for (const slot of slots) result[slot.key] = overrides[slot.key] ?? auto[slot.key] ?? ''
    return result
  }, [auto, overrides, slots])
  const matched = slots.filter((slot) => effective[slot.key]).length

  const changePrefix = (next: string) => {
    setPrefix(next)
    setOverrides({})
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Link2 size={16} className="text-primary" aria-hidden="true" />
          {t('designer.templateBinding.title', { name: request.name })}
        </DialogTitle>
        <DialogDescription className="sr-only">{t('designer.templateBinding.description')}</DialogDescription>
      </DialogHeader>

      <div className="space-y-2">
        <Input
          label={t('designer.templateBinding.prefix')}
          placeholder={t('designer.templateBinding.prefixPlaceholder')}
          value={prefix}
          onChange={(event) => changePrefix(event.target.value)}
          className="font-mono"
          autoFocus
        />
        {suggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="flex items-center gap-1 text-2xs text-muted-foreground">
              <Sparkles size={12} aria-hidden="true" />
              {t('designer.templateBinding.suggestions')}
            </span>
            {suggestions.map((suggestion) => (
              <Toggle
                key={suggestion.prefix}
                size="xs"
                variant="outline"
                pressed={suggestion.prefix === prefix}
                onPressedChange={() => changePrefix(suggestion.prefix)}
                className="gap-1.5 px-2.5 font-mono data-[state=on]:border-border data-[state=on]:bg-secondary data-[state=on]:text-secondary-foreground"
              >
                {suggestion.prefix || t('designer.templateBinding.noPrefix')}
                <span className="font-sans text-3xs text-muted-foreground">
                  {t('designer.templateBinding.suggestionCount', {
                    matched: suggestion.matches,
                    total: slots.length,
                  })}
                </span>
              </Toggle>
            ))}
          </div>
        )}
      </div>

      <p className="text-xs font-medium" aria-live="polite">
        {t('designer.templateBinding.matched', { matched, total: slots.length })}
      </p>

      <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-border">
        <Table wrapperClassName="overflow-visible" className="table-fixed text-xs">
          <TableHeader className="sticky top-0 z-10 bg-muted/80 backdrop-blur">
            <TableRow className="hover:bg-transparent">
              <TableHead className={cn(SLOT_HEAD_CLASS, 'w-[38%]')}>{t('designer.templateBinding.slot')}</TableHead>
              <TableHead className={SLOT_HEAD_CLASS}>{t('designer.templateBinding.tag')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {slots.map((slot) => {
              const tagId = effective[slot.key]
              const isAuto = Boolean(tagId) && overrides[slot.key] === undefined
              return (
                <TableRow key={slot.key} className="border-border/70 align-top hover:bg-transparent">
                  <TableCell className="px-3 py-2 align-top">
                    <SimpleTooltip content={slot.label}>
                      <p className="truncate font-medium">{slot.label}</p>
                    </SimpleTooltip>
                    <SimpleTooltip content={t('designer.templateBinding.expected')}>
                      <p className="truncate font-mono text-2xs text-muted-foreground">
                        {prefix}
                        {slot.suffix}
                      </p>
                    </SimpleTooltip>
                  </TableCell>
                  <TableCell className="px-3 py-2 align-top">
                    <div className="flex items-center gap-2">
                      <TagPicker
                        tags={tags}
                        value={tagId || undefined}
                        ariaLabel={t('designer.templateBinding.tagOf', { label: slot.label })}
                        placeholder={t('designer.templateBinding.unmatched')}
                        onChange={(id) => setOverrides((current) => ({ ...current, [slot.key]: id }))}
                        onClear={() => setOverrides((current) => ({ ...current, [slot.key]: '' }))}
                        className="min-w-0 flex-1"
                      />
                      <Badge
                        variant="outline"
                        size="sm"
                        className={cn('shrink-0', isAuto ? 'border-success/40 text-success' : 'invisible')}
                      >
                        {t('designer.templateBinding.autoMatched')}
                      </Badge>
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>

      <DialogFooter className="gap-2 sm:justify-between">
        <Button type="button" variant="ghost" onClick={() => onConfirm(null)}>
          {t('designer.templateBinding.skip')}
        </Button>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
          <Button type="button" onClick={() => onConfirm(effective)}>
            <Link2 size={14} aria-hidden="true" />
            {t('designer.templateBinding.insert')}
          </Button>
        </div>
      </DialogFooter>
    </>
  )
}
