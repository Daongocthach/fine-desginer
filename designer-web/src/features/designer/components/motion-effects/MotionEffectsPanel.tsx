import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Sparkles } from 'lucide-react'
import { CountBadge } from '@/common/components/ui/count-badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import type { DesignerWidget, WidgetBinding, WidgetConfig } from '@/features/widgets/types'
import { InspectorAddButton } from '../inspector/InspectorButtons'
import { InspectorHint } from '../inspector/InspectorControls'
import type { TagOption } from '../../utils/tag-picker.utils'
import {
  defaultMotionSettings,
  motionSettingsOf,
  motionTransform,
  type MotionEffectKind,
  type MotionEffectSettings,
} from '../../utils/motion-effects.utils'
import { MotionEffectCard } from './MotionEffectCard'
import { MotionEffectIcon } from './MotionEffectIcon'

export interface MotionEffectsPanelProps {
  projectId?: string
  widget: DesignerWidget
  /** Effect kinds this widget offers, in menu order. */
  kinds: readonly MotionEffectKind[]
  /** Active binding index of each effect property (the last binding of a property wins). */
  active: Map<string, number>
  tags: readonly TagOption[]
  tagById: Map<string, TagOption>
  disabled: boolean
  onBindingsChange: (next: WidgetBinding[]) => void
  onConfigChange?: (patch: WidgetConfig) => void
}

interface Draft {
  kind: MotionEffectKind
  settings: MotionEffectSettings
}

const P = 'designer.binding.motion'

/**
 * "Hiệu ứng động": one card per effect instead of one tag slot per property.
 * "+ Add effect" lists the effects with what they are for; a new card stays a
 * draft (kept here) until a tag is picked, since a binding needs a tag.
 */
export function MotionEffectsPanel({
  projectId,
  widget,
  kinds,
  active,
  tags,
  tagById,
  disabled,
  onBindingsChange,
  onConfigChange,
}: MotionEffectsPanelProps) {
  const { t } = useTranslation()
  const bindings = widget.bindings ?? []
  const [drafts, setDrafts] = useState<{ widgetId: string; items: Draft[] }>({ widgetId: widget.id, items: [] })
  const draftItems = drafts.widgetId === widget.id ? drafts.items : []
  const setDraftItems = (items: Draft[]) => setDrafts({ widgetId: widget.id, items })

  const bound = kinds
    .filter((kind) => active.has(kind))
    .map((kind) => ({ kind, index: active.get(kind) as number }))
    .sort((a, b) => a.index - b.index)
  const boundKinds = new Set(bound.map((item) => item.kind))
  const pending = draftItems.filter((draft) => !boundKinds.has(draft.kind))
  const used = new Set<MotionEffectKind>([...boundKinds, ...pending.map((draft) => draft.kind)])

  const withWidget = (next: WidgetBinding[]) =>
    onBindingsChange(next.map((binding) => ({ ...binding, widgetId: widget.id })))

  const updateAt = (index: number, patch: Partial<WidgetBinding>) =>
    withWidget(bindings.map((binding, i) => (i === index ? { ...binding, ...patch } : binding)))

  const saveSettings = (index: number, kind: MotionEffectKind, settings: MotionEffectSettings) => {
    const transform = motionTransform(kind, settings)
    updateAt(index, { transform, config: transform })
  }

  const bindDraft = (draft: Draft, tagId: string) => {
    const transform = motionTransform(draft.kind, draft.settings)
    setDraftItems(draftItems.filter((item) => item.kind !== draft.kind))
    withWidget([
      ...bindings,
      { widgetId: widget.id, tagId, property: draft.kind, bindingType: 'READ', transform, config: transform },
    ])
  }

  const add = (kind: MotionEffectKind) => {
    if (used.has(kind)) return
    setDraftItems([...pending, { kind, settings: defaultMotionSettings(kind) }])
  }

  const cardProps = { projectId, tags, tagById, config: widget.config, disabled, onConfigChange }

  return (
    <div className="space-y-1.5 border-t border-border/50 pt-2" aria-label={t('designer.binding.effects')}>
      <p className="flex h-6 items-center gap-1.5 text-xs text-muted-foreground select-none">
        <Sparkles size={13} aria-hidden="true" className="shrink-0" />
        <span className="flex-1">{t('designer.binding.effects')}</span>
        {bound.length > 0 && <CountBadge value={bound.length} />}
      </p>

      {bound.length + pending.length > 0 ? (
        <ul className="space-y-1.5">
          {bound.map(({ kind, index }) => (
            <MotionEffectCard
              key={`b-${bindings[index].id ?? index}-${kind}`}
              kind={kind}
              tagId={bindings[index].tagId}
              settings={motionSettingsOf(kind, bindings[index])}
              onTag={(tagId) => updateAt(index, { tagId })}
              onSettings={(settings) => saveSettings(index, kind, settings)}
              onRemove={() => withWidget(bindings.filter((_, i) => i !== index))}
              {...cardProps}
            />
          ))}
          {pending.map((draft) => (
            <MotionEffectCard
              key={`d-${draft.kind}`}
              kind={draft.kind}
              settings={draft.settings}
              onTag={(tagId) => bindDraft(draft, tagId)}
              onSettings={(settings) =>
                setDraftItems(pending.map((item) => (item.kind === draft.kind ? { ...item, settings } : item)))
              }
              onRemove={() => setDraftItems(pending.filter((item) => item.kind !== draft.kind))}
              {...cardProps}
            />
          ))}
        </ul>
      ) : (
        <InspectorHint>{t(`${P}.empty`)}</InspectorHint>
      )}

      {bound.length > 0 && <InspectorHint>{t(`${P}.previewOnly`)}</InspectorHint>}

      <DropdownMenu>
        <DropdownMenuTrigger asChild disabled={disabled}>
          <InspectorAddButton disabled={disabled}>{t(`${P}.add`)}</InspectorAddButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          {kinds.map((kind) => (
            <DropdownMenuItem
              key={kind}
              disabled={used.has(kind)}
              onSelect={() => add(kind)}
              className="flex items-start gap-2 py-1.5"
            >
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <MotionEffectIcon kind={kind} size={13} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-medium">{t(`${P}.kinds.${kind}`)}</span>
                <span className="block text-2xs leading-snug text-muted-foreground">{t(`${P}.kindHelp.${kind}`)}</span>
              </span>
              {used.has(kind) && (
                <Check size={13} aria-label={t(`${P}.alreadyAdded`)} className="mt-1 shrink-0 text-primary" />
              )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
