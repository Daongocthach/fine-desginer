import { useScreenWidgets } from '@/features/widgets/hooks'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Wand2, X } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { WidgetAction } from '@/features/widgets/types'
import { popupContentTagIds, popupTagMapOf, type PopupTagMap } from '@/features/widgets/utils/popup-params.utils'
import { commonNamePrefix, matchSlotTags, suggestSlotPrefixes, type TemplateSlot } from '../../utils/symbol.utils'
import type { TagOption } from '../../utils/tag-picker.utils'
import { TagPicker } from '../TagPicker'

interface PopupParamsFormProps {
  action: WidgetAction
  /** Widgets of the screen, to read the popup's content. */
  tags: readonly TagOption[]
  onChange: (action: WidgetAction) => void
}

/**
 * Parameters of a parameterized popup (faceplate): the tags the popup uses
 * and the tag each one shows when this action opens it. A device prefix
 * (`P102_`) fills them by name; each row can be changed by hand.
 */
export function PopupParamsForm({ action, tags, onChange }: PopupParamsFormProps) {
  const { t } = useTranslation()
  const widgetsQuery = useScreenWidgets(action.target ?? undefined)
  const screenWidgets = useMemo(() => widgetsQuery.data ?? [], [widgetsQuery.data])
  const tagMap = popupTagMapOf(action.config) ?? {}
  const prefixValue =
    typeof (action.config as { tagPrefix?: unknown } | undefined)?.tagPrefix === 'string'
      ? String((action.config as { tagPrefix?: string }).tagPrefix)
      : ''
  const [prefix, setPrefix] = useState(prefixValue)
  const tagsById = useMemo(() => new Map(tags.map((tag) => [tag.id.toLowerCase(), tag])), [tags])
  const slots = useMemo<TemplateSlot[]>(() => {
    if (!action.target) return []
    const ids = popupContentTagIds(screenWidgets, new Set(tagsById.keys()))
    const names = ids.map((id) => tagsById.get(id)?.name ?? id)
    const shared = commonNamePrefix(names)
    return ids.map((id, index) => ({ key: id, label: names[index], suffix: names[index].slice(shared.length) }))
  }, [action.target, screenWidgets, tagsById])
  const suggestions = useMemo(() => suggestSlotPrefixes(slots, tags), [slots, tags])

  if (!action.target || slots.length === 0) return null

  const save = (next: PopupTagMap, nextPrefix?: string) => {
    const cleaned = Object.fromEntries(Object.entries(next).filter(([from, to]) => to && to !== from))
    const config = { ...(action.config ?? {}) } as Record<string, unknown>
    if (Object.keys(cleaned).length) config.tagMap = cleaned
    else delete config.tagMap
    if (nextPrefix !== undefined) {
      if (nextPrefix) config.tagPrefix = nextPrefix
      else delete config.tagPrefix
    }
    onChange({ ...action, config: config as WidgetAction['config'] })
  }
  const applyPrefix = (value: string) => {
    setPrefix(value)
    save(matchSlotTags(slots, tags, value), value)
  }
  const mapped = slots.filter((slot) => tagMap[slot.key]).length

  return (
    <div className="space-y-2 rounded-lg border border-dashed border-border p-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-2xs font-semibold text-foreground">{t('designer.actionsPanel.popupParams')}</span>
        <Badge variant="offline">
          {t('designer.actionsPanel.popupParamsMapped', { count: mapped, total: slots.length })}
        </Badge>
      </div>
      <p className="text-2xs text-muted-foreground">{t('designer.actionsPanel.popupParamsHint')}</p>
      <div className="flex items-end gap-1.5">
        <Input
          label={t('designer.actionsPanel.popupParamsPrefix')}
          placeholder="P102_"
          value={prefix}
          onChange={(event) => setPrefix(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              applyPrefix(prefix.trim())
            }
          }}
          className="h-8 text-xs"
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-8 gap-1 text-xs"
          onClick={() => applyPrefix(prefix.trim())}
        >
          <Wand2 size={13} aria-hidden="true" />
          {t('designer.actionsPanel.popupParamsApply')}
        </Button>
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1" aria-label={t('designer.actionsPanel.popupParamsSuggestions')}>
          {suggestions.map((item) => (
            <Button
              key={item.prefix}
              type="button"
              size="xs"
              variant={item.prefix === prefixValue ? 'secondary' : 'ghost'}
              className="h-6 px-2 font-mono text-2xs"
              onClick={() => applyPrefix(item.prefix)}
            >
              {item.prefix || '—'} · {item.matches}/{slots.length}
            </Button>
          ))}
        </div>
      )}
      <ul className="space-y-1.5">
        {slots.map((slot) => (
          <li key={slot.key} className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)_auto] items-center gap-1.5">
            <SimpleTooltip content={slot.label}>
              <span className="truncate font-mono text-2xs text-muted-foreground">{slot.label}</span>
            </SimpleTooltip>
            <TagPicker
              tags={tags}
              value={tagMap[slot.key] ?? slot.key}
              onChange={(tagId) => save({ ...tagMap, [slot.key]: tagId })}
              ariaLabel={t('designer.actionsPanel.popupParamsTarget', { name: slot.label })}
            />
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              disabled={!tagMap[slot.key]}
              aria-label={t('designer.actionsPanel.popupParamsReset', { name: slot.label })}
              onClick={() => {
                const next = { ...tagMap }
                delete next[slot.key]
                save(next)
              }}
            >
              <X size={12} />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}
