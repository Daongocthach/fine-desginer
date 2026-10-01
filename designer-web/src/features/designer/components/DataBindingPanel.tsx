import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link2, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { useProjectTags } from '@/features/tags/hooks'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import type { DesignerTag, DesignerWidget, WidgetBinding, WidgetBindingType } from '@/features/widgets/types'

export interface DataBindingPanelProps {
  projectId?: string
  widget?: DesignerWidget | null
  /** Pass already-loaded project tags to avoid a duplicate request. */
  tags?: DesignerTag[]
  onChange?: (bindings: WidgetBinding[]) => void
  disabled?: boolean
  className?: string
}

const emptyTags: DesignerTag[] = []

function defaultProperty(type?: string): string {
  switch (type?.toUpperCase()) {
    case 'TEXT':
      return 'text'
    case 'BUTTON':
    case 'PUSH_BUTTON':
    case 'NAVIGATION_BUTTON':
    case 'POPUP_BUTTON':
      return 'disabled'
    case 'INDICATOR':
    case 'LED':
    case 'GAUGE':
    case 'TANK':
    case 'PROGRESS_BAR':
    case 'SLIDER':
    case 'NUMERIC_VALUE':
    case 'NUMERIC_INPUT':
      return 'value'
    case 'IMAGE':
      return 'src'
    case 'CHART':
    case 'REALTIME_TREND':
      return 'series'
    case 'PUMP':
    case 'MOTOR':
    case 'VALVE':
    case 'FAN':
      return 'state'
    default:
      return 'value'
  }
}

function propertyOptions(widget: DesignerWidget): string[] {
  const schema = widget.definition?.propertySchema
  if (schema && typeof schema === 'object' && !Array.isArray(schema)) {
    const bindable = (schema as { bindable?: unknown }).bindable
    if (Array.isArray(bindable) && bindable.every((property) => typeof property === 'string')) {
      return [...new Set(bindable as string[])]
    }
  }
  const byType: Record<string, string[]> = {
    TEXT: ['text', 'color', 'visible'],
    BUTTON: ['text', 'disabled', 'visible'],
    PUSH_BUTTON: ['text', 'disabled', 'visible'],
    NAVIGATION_BUTTON: ['text', 'disabled', 'visible'],
    POPUP_BUTTON: ['text', 'disabled', 'visible'],
    INDICATOR: ['value', 'state', 'color', 'visible'],
    LED: ['value', 'color', 'state', 'visible'],
    GAUGE: ['value', 'color', 'visible'],
    TANK: ['value', 'color', 'visible'],
    PROGRESS_BAR: ['value', 'color', 'visible'],
    SLIDER: ['value', 'disabled', 'visible'],
    NUMERIC_VALUE: ['value', 'color', 'visible'],
    NUMERIC_INPUT: ['value', 'disabled', 'visible'],
    SWITCH: ['value', 'state', 'disabled', 'visible'],
    TOGGLE_BUTTON: ['value', 'state', 'disabled', 'visible'],
    PUMP: ['state', 'value', 'color', 'visible'],
    MOTOR: ['state', 'value', 'color', 'visible'],
    VALVE: ['state', 'value', 'color', 'visible'],
    FAN: ['state', 'value', 'color', 'visible'],
    CHART: ['series', 'visible'],
    REALTIME_TREND: ['series', 'visible'],
    IMAGE: ['src', 'opacity', 'visible'],
  }
  return byType[widget.type.toUpperCase()] ?? ['value', 'visible']
}

function tagLabel(tag: Pick<DesignerTag, 'name' | 'dataType' | 'address'>): string {
  const meta: string[] = []
  if (tag.dataType) meta.push(tag.dataType)
  if (tag.address) meta.push(tag.address)
  return meta.length > 0 ? `${tag.name} (${meta.join(' · ')})` : tag.name
}

export function DataBindingPanel({
  projectId,
  widget,
  tags: providedTags,
  onChange,
  disabled = false,
  className,
}: DataBindingPanelProps) {
  const { t } = useTranslation()
  const tagsQuery = useProjectTags(projectId, !providedTags)
  const fetchedTags = tagsQuery.data ?? emptyTags
  const loading = tagsQuery.isLoading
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

  if (!widget) {
    return (
      <div className={className || 'space-y-1 text-xs text-muted-foreground'}>
        <span className="font-semibold text-foreground">{t('designer.properties.binding')}</span>
        <p className="text-[11px]">{t('designer.properties.selectWidgetForTags')}</p>
      </div>
    )
  }

  const bindings = widget.bindings ?? []
  const availableProperties = propertyOptions(widget)
  const updateBindings = (next: WidgetBinding[]) =>
    onChange?.(next.map((binding) => ({ ...binding, widgetId: widget.id })))

  const updateBinding = (index: number, patch: Partial<WidgetBinding>) => {
    updateBindings(
      bindings.map((binding, bindingIndex) => (bindingIndex === index ? { ...binding, ...patch } : binding)),
    )
  }

  const addBinding = () => {
    const firstTag = tags[0]
    if (!firstTag) return
    const usedProperties = new Set(bindings.map((b) => b.property))
    const nextProp = availableProperties.find((p) => !usedProperties.has(p)) ?? defaultProperty(widget.type)
    updateBindings([
      ...bindings,
      {
        widgetId: widget.id,
        tagId: firstTag.id,
        property: nextProp,
        bindingType: 'READ',
        transform: {},
      },
    ])
  }

  return (
    <section className={className || 'space-y-2.5'} aria-label={t('designer.properties.binding')}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
          <Link2 size={13} className="text-primary" />
          <span>{t('designer.properties.binding')}</span>
          {bindings.length > 0 && (
            <Badge variant="secondary" size="sm" className="h-4.5 px-1.5 text-[10px] font-mono">
              {bindings.length}
            </Badge>
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={addBinding}
          disabled={disabled || loading || tags.length === 0}
          className="h-6 gap-1 px-2 text-[11px]"
        >
          <Plus size={11} /> {t('common.add')}
        </Button>
      </div>

      {loading && (
        <p className="text-[11px] text-muted-foreground animate-pulse">{t('designer.properties.loadingTags')}</p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-md border border-rose-200 bg-rose-50 p-2 text-[11px] text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300"
        >
          {error}
        </p>
      )}
      {!loading && tags.length === 0 && (
        <p className="rounded-md border border-dashed border-border/80 p-2.5 text-center text-[11px] text-muted-foreground">
          {t('designer.properties.noAvailableTags')}
        </p>
      )}

      {/* Empty State */}
      {!loading && tags.length > 0 && bindings.length === 0 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addBinding}
          disabled={disabled || loading}
          className="w-full h-8 border-dashed border-border/80 text-muted-foreground hover:text-primary hover:border-primary/50 hover:bg-primary/5 gap-1.5 text-xs font-normal"
        >
          <Plus size={12} /> {t('designer.properties.addBinding')}
        </Button>
      )}

      {/* Bindings List */}
      {bindings.length > 0 && (
        <div className="space-y-1.5">
          {bindings.map((binding, index) => (
            <div
              key={binding.id ?? `${binding.tagId}-${binding.property}-${index}`}
              className="space-y-2 rounded-xl border border-border/70 bg-slate-50/70 p-2.5 transition-colors hover:border-slate-300 dark:border-slate-800/80 dark:bg-slate-900/50 dark:hover:border-slate-700"
            >
              {/* Row 1: Thuộc tính + Chế độ + Nút xóa */}
              <div className="flex items-end gap-1.5">
                <Select
                  value={binding.property ?? ''}
                  onValueChange={(property) => updateBinding(index, { property })}
                  disabled={disabled}
                >
                  <SelectTrigger
                    label={t('designer.properties.bindingPropertyShort')}
                    containerClassName="min-w-0 flex-1"
                    className="h-7 rounded-lg px-2 text-xs font-medium"
                  >
                    <SelectValue placeholder={t('designer.properties.bindingProperty')} />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    {!availableProperties.includes(binding.property ?? '') && binding.property && (
                      <SelectItem value={binding.property}>{binding.property}</SelectItem>
                    )}
                    {availableProperties.map((property) => (
                      <SelectItem key={property} value={property}>
                        {property}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={binding.bindingType ?? 'READ'}
                  onValueChange={(bindingType) =>
                    updateBinding(index, { bindingType: bindingType as WidgetBindingType })
                  }
                  disabled={disabled}
                >
                  <SelectTrigger
                    label={t('designer.properties.bindingModeShort')}
                    containerClassName="w-[100px] shrink-0"
                    className="h-7 rounded-lg px-2 text-[11px] font-medium"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="text-xs">
                    <SelectItem value="READ">{t('designer.properties.bindingRead')}</SelectItem>
                    <SelectItem value="WRITE">{t('designer.properties.bindingWrite')}</SelectItem>
                    <SelectItem value="TWO_WAY">{t('designer.properties.bindingTwoWay')}</SelectItem>
                  </SelectContent>
                </Select>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t('designer.properties.deleteBindingIndex', { index: index + 1 })}
                  title={t('designer.properties.deleteBinding')}
                  onClick={() => updateBindings(bindings.filter((_, bindingIndex) => bindingIndex !== index))}
                  disabled={disabled}
                  className="h-7 w-7 shrink-0 text-muted-foreground hover:bg-rose-50 hover:text-destructive dark:hover:bg-rose-950/40"
                >
                  <Trash2 size={13} />
                </Button>
              </div>

              {/* Row 2: Chọn Biến / Tag */}
              <Select
                value={binding.tagId ?? ''}
                onValueChange={(tagId) => updateBinding(index, { tagId })}
                disabled={disabled}
              >
                <SelectTrigger
                  label={t('designer.properties.bindingTag')}
                  className="h-7 rounded-lg px-2 font-mono text-xs"
                >
                  <SelectValue placeholder={t('designer.properties.selectTagPlaceholder')} />
                </SelectTrigger>
                <SelectContent className="text-xs">
                  {tags.map((tag) => (
                    <SelectItem key={tag.id} value={tag.id} className="font-mono">
                      {tagLabel(tag)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
