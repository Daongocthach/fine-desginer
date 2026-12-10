import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link2 } from 'lucide-react'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Button } from '@/common/components/ui/button'
import { CountBadge } from '@/common/components/ui/count-badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { useStableCallback } from '@/hooks/useStableCallback'
import { useProjectTags } from '@/features/tags/hooks'
import { BindingPropertyRow } from './BindingPropertyRow'
import { BindingTransformEditor } from './BindingTransformEditor'
import { MotionEffectsPanel } from './motion-effects/MotionEffectsPanel'
import { MOTION_EFFECT_KINDS } from '../utils/motion-effects.utils'
import { colorBindingTransform } from '../utils/color-rules.utils'
import { isColorBindingProperty } from '../utils/color-binding.utils'
import { bindablePropertiesOf, defaultBindingPropertyOf, DYNAMIC_PROPERTIES } from '../utils/binding.utils'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { getTextTemplate } from '@/features/widgets/utils/text-template'
import type { DesignerTag, DesignerWidget, WidgetBinding, WidgetConfig } from '@/features/widgets/types'

export interface DataBindingPanelProps {
  projectId?: string
  widget?: DesignerWidget | null
  /** Pass already-loaded project tags to avoid a duplicate request. */
  tags?: DesignerTag[]
  onChange?: (bindings: WidgetBinding[]) => void
  /** Widget config changes of the motion effect cards (blink / spin speed). */
  onConfigChange?: (patch: WidgetConfig) => void
  disabled?: boolean
  className?: string
  /** Show the panel title (off when a surrounding group already shows it). */
  showTitle?: boolean
}

const emptyTags: DesignerTag[] = []
const emptyBindings: WidgetBinding[] = []
const dynamicProperties = new Set<string>(DYNAMIC_PROPERTIES)
/** Rows of the "other bindings" list mounted at once; more come with "show more". */
const OTHER_PAGE_SIZE = 10

/**
 * Tag bindings of one widget, one row per property the widget can bind: an
 * empty slot to click, or the tag that drives it. Each property takes one tag.
 * Motion effects are cards of their own (MotionEffectsPanel); bindings on properties the widget does
 * not list (older ones) and superseded duplicates are listed last.
 */
export function DataBindingPanel({
  projectId,
  widget,
  tags: providedTags,
  onChange,
  onConfigChange,
  disabled = false,
  className,
  showTitle = true,
}: DataBindingPanelProps) {
  const { t } = useTranslation()
  const tagsQuery = useProjectTags(projectId, !providedTags)
  const fetchedTags = tagsQuery.data ?? emptyTags
  const error =
    tagsQuery.error instanceof Error
      ? tagsQuery.error.message
      : tagsQuery.error
        ? t('designer.properties.loadTagsError')
        : null

  const tags = useMemo(
    () => (providedTags ?? fetchedTags).filter((tag) => tagBelongsToProject(tag, projectId)),
    [fetchedTags, projectId, providedTags],
  )
  const tagById = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags])

  const widgetId = widget?.id
  const bindings = widget?.bindings ?? emptyBindings
  const [otherLimit, setOtherLimit] = useState<{ widgetId?: string; limit: number }>({ limit: OTHER_PAGE_SIZE })
  const [transformIndex, setTransformIndex] = useState<number | null>(null)

  const properties = useMemo(() => {
    if (!widget) return []
    const props = bindablePropertiesOf(widget)
    if (widget.type.toUpperCase() === 'TEXT' || Boolean(getTextTemplate(widget))) {
      return props.filter((p) => p !== 'text')
    }
    return props
  }, [widget])

  const layout = useMemo(() => {
    // At runtime the last binding of a property wins.
    const active = new Map<string, number>()
    bindings.forEach((binding, index) => active.set(binding.property ?? '', index))
    const listed = new Set(properties)
    const main = properties.filter((p) => !dynamicProperties.has(p))
    const effects = properties.filter((p) => dynamicProperties.has(p))
    const others: Array<{ property: string; index: number; unused: boolean }> = []
    bindings.forEach((binding, index) => {
      const property = binding.property ?? ''
      const unused = active.get(property) !== index
      if (unused || !listed.has(property)) others.push({ property, index, unused })
    })
    return { active, main, effects, others }
  }, [bindings, properties])

  const primaryProperty = widget ? defaultBindingPropertyOf(widget) : undefined
  const effectKinds = MOTION_EFFECT_KINDS.filter((kind) => layout.effects.includes(kind))
  const limit = otherLimit.widgetId === widgetId ? otherLimit.limit : OTHER_PAGE_SIZE
  const boundCount = layout.active.size

  const updateBindings = (next: WidgetBinding[]) =>
    onChange?.(next.map((binding) => ({ ...binding, widgetId: widgetId ?? binding.widgetId })))

  const updateBinding = useStableCallback((index: number, patch: Partial<WidgetBinding>) => {
    updateBindings(bindings.map((binding, i) => (i === index ? { ...binding, ...patch } : binding)))
  })

  const removeBinding = useStableCallback((index: number) => {
    updateBindings(bindings.filter((_, i) => i !== index))
  })

  const bindTag = useStableCallback((property: string, tagId: string, index?: number) => {
    if (!widget) return
    if (index !== undefined) return updateBinding(index, { tagId })
    // A colour property starts with colours that fit the tag (on/off, thresholds or states).
    const transform = isColorBindingProperty(property) ? colorBindingTransform(tagById.get(tagId)?.dataType) : {}
    updateBindings([
      ...bindings,
      { widgetId: widget.id, tagId, property, bindingType: 'READ', transform, config: transform },
    ])
  })

  if (!widget) {
    return (
      <div className={className || 'space-y-1 text-xs text-muted-foreground'}>
        <span className="font-semibold text-foreground">{t('designer.properties.binding')}</span>
        <p className="text-2xs">{t('designer.properties.selectWidgetForTags')}</p>
      </div>
    )
  }

  const renderRow = (property: string, index: number | undefined, unused = false) => (
    <BindingPropertyRow
      key={index === undefined ? `slot-${property}` : `b-${bindings[index].id ?? index}`}
      projectId={projectId}
      widget={widget}
      property={property}
      binding={index === undefined ? undefined : bindings[index]}
      index={index}
      tags={tags}
      tagById={tagById}
      primary={property === primaryProperty && !unused}
      unused={unused}
      disabled={disabled}
      onBind={bindTag}
      onUpdate={updateBinding}
      onRemove={removeBinding}
      onOpenTransform={setTransformIndex}
    />
  )

  return (
    <div className={className || 'space-y-1'} aria-label={t('designer.properties.binding')}>
      {!showTitle && (
        <p className="flex h-6 items-center border-t border-border/50 pt-2 text-2xs text-muted-foreground select-none">
          {t('designer.binding.drivenTitle')}
        </p>
      )}
      {showTitle && (
        <span className="flex min-h-7 items-center gap-1.5 text-xs font-semibold text-foreground">
          <Link2 size={13} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          <span className="truncate">{t('designer.binding.listTitle')}</span>
          {boundCount > 0 && <CountBadge value={boundCount} tone="primary" className="font-mono" />}
        </span>
      )}

      {error && (
        <Alert variant="destructive" className="rounded-md p-2">
          <AlertDescription className="text-2xs">{error}</AlertDescription>
        </Alert>
      )}
      {!tagsQuery.isLoading && tags.length === 0 && (
        <p className="text-2xs text-muted-foreground">{t('designer.binding.noTags')}</p>
      )}

      <ul aria-label={t('designer.binding.listTitle')}>
        {layout.main.map((property) => renderRow(property, layout.active.get(property)))}
      </ul>

      {effectKinds.length > 0 && (
        <MotionEffectsPanel
          projectId={projectId}
          widget={widget}
          kinds={effectKinds}
          active={layout.active}
          tags={tags}
          tagById={tagById}
          disabled={disabled}
          onBindingsChange={updateBindings}
          onConfigChange={onConfigChange}
        />
      )}

      {layout.others.length > 0 && (
        <div className="border-t border-border/50 pt-1">
          <p className="flex h-7 items-center gap-1.5 text-xs text-muted-foreground">
            {t('designer.binding.otherBindings')}
            <CountBadge value={layout.others.length} />
          </p>
          <ul>{layout.others.slice(0, limit).map((item) => renderRow(item.property, item.index, item.unused))}</ul>
          {layout.others.length > limit && (
            <Button
              type="button"
              variant="link"
              size="xs"
              onClick={() => setOtherLimit({ widgetId, limit: limit + OTHER_PAGE_SIZE * 5 })}
              className="h-7 px-0 text-2xs"
            >
              {t('designer.binding.showMore', { count: layout.others.length - limit })}
            </Button>
          )}
        </div>
      )}

      <Dialog open={transformIndex !== null} onOpenChange={(open) => !open && setTransformIndex(null)}>
        <DialogContent aria-describedby={undefined} className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t('designer.binding.guide.title')}</DialogTitle>
          </DialogHeader>
          {transformIndex !== null && bindings[transformIndex] && (
            <div className="pt-2">
              <BindingTransformEditor
                property={bindings[transformIndex].property}
                transform={bindings[transformIndex].transform ?? bindings[transformIndex].config ?? {}}
                disabled={disabled}
                tags={tags}
                onChange={(next) => updateBinding(transformIndex, { transform: next, config: next })}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
