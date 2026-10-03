import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, ChevronRight, Link2, Plus, Search, SlidersHorizontal, Trash2 } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { useStableCallback } from '@/hooks/useStableCallback'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { useProjectTags } from '@/features/tags/hooks'
import { useSimulatorOverrides, useSimulatorStatus } from '../hooks/useSimulatorValues'
import { BindingTransformEditor } from './BindingTransformEditor'
import { TagPicker } from './TagPicker'
import type { TagOption } from '../utils/tag-picker.utils'
import { bindablePropertiesOf, defaultBindingProperty } from '../utils/binding.utils'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { getTextTemplate } from '@/features/widgets/utils/text-template'
import type { DesignerTag, DesignerWidget, WidgetBinding, WidgetBindingType } from '@/features/widgets/types'

export interface DataBindingPanelProps {
  projectId?: string
  widget?: DesignerWidget | null
  /** Pass already-loaded project tags to avoid a duplicate request. */
  tags?: DesignerTag[]
  onChange?: (bindings: WidgetBinding[]) => void
  disabled?: boolean
  className?: string
  /** Hide the title and count when a surrounding group already shows them. */
  showTitle?: boolean
  onRegisterAdd?: (addFn: () => void) => void
}

const emptyTags: DesignerTag[] = []
const emptyBindings: WidgetBinding[] = []
/** Binding rows mounted at once; widgets bound to 1000 tags would otherwise mount 3000 dropdowns. */
const BINDINGS_PAGE_SIZE = 10

export function DataBindingPanel({
  projectId,
  widget,
  tags: providedTags,
  onChange,
  disabled = false,
  className,
  showTitle = true,
  onRegisterAdd,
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

  const widgetId = widget?.id
  const bindings = widget?.bindings ?? emptyBindings
  // Paging and filter belong to the selected widget; switching widgets starts over.
  const [view, setView] = useState<{ widgetId?: string; page: number; filter: string }>({ page: 0, filter: '' })
  const currentView = view.widgetId === widgetId ? view : { widgetId, page: 0, filter: '' }
  const filter = currentView.filter
  const setFilter = (next: string) => setView({ widgetId, page: 0, filter: next })
  const setPage = (next: number) => setView({ ...currentView, widgetId, page: next })

  const availableProperties = useMemo(() => {
    if (!widget) return []
    const props = bindablePropertiesOf(widget)
    if (widget.type.toUpperCase() === 'TEXT' || Boolean(getTextTemplate(widget))) {
      return props.filter((p) => p !== 'text')
    }
    return props
  }, [widget])
  const tagById = useMemo(() => new Map(tags.map((tag) => [tag.id, tag])), [tags])
  const filteredEntries = useMemo(() => {
    const entries = bindings.map((binding, index) => ({ binding, index }))
    const needle = filter.trim().toLowerCase()
    if (!needle) return entries
    return entries.filter(({ binding }) => {
      const tag = binding.tagId ? tagById.get(binding.tagId) : undefined
      return [binding.property, binding.bindingType, tag?.name, tag?.address].some((text) =>
        text?.toLowerCase().includes(needle),
      )
    })
  }, [bindings, filter, tagById])
  const pageCount = Math.max(1, Math.ceil(filteredEntries.length / BINDINGS_PAGE_SIZE))
  const safePage = Math.min(currentView.page, pageCount - 1)
  const pageEntries = filteredEntries.slice(safePage * BINDINGS_PAGE_SIZE, (safePage + 1) * BINDINGS_PAGE_SIZE)

  const updateBindings = (next: WidgetBinding[]) =>
    onChange?.(next.map((binding) => ({ ...binding, widgetId: widgetId ?? binding.widgetId })))

  // Stable identities keep memoized rows from re-rendering on every panel render.
  const updateBinding = useStableCallback((index: number, patch: Partial<WidgetBinding>) => {
    updateBindings(
      bindings.map((binding, bindingIndex) => (bindingIndex === index ? { ...binding, ...patch } : binding)),
    )
  })
  const removeBinding = useStableCallback((index: number) => {
    updateBindings(bindings.filter((_, bindingIndex) => bindingIndex !== index))
  })

  const addBinding = useStableCallback(() => {
    if (!widget) return
    const firstTag = tags[0]
    if (!firstTag) return
    const usedProperties = new Set(bindings.map((b) => b.property))
    const nextProp = availableProperties.find((p) => !usedProperties.has(p)) ?? defaultBindingProperty(widget.type)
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
    // Show the page holding the new row.
    setView({ widgetId, page: Math.floor(bindings.length / BINDINGS_PAGE_SIZE), filter: '' })
  })

  const prevCountRef = useRef(bindings.length)
  useEffect(() => {
    if (bindings.length > prevCountRef.current) {
      setView({ widgetId, page: Math.floor((bindings.length - 1) / BINDINGS_PAGE_SIZE), filter: '' })
    }
    prevCountRef.current = bindings.length
  }, [bindings.length, widgetId])

  useEffect(() => {
    onRegisterAdd?.(addBinding)
  }, [addBinding, onRegisterAdd])

  if (!widget) {
    return (
      <div className={className || 'space-y-1 text-xs text-muted-foreground'}>
        <span className="font-semibold text-foreground">{t('designer.properties.binding')}</span>
        <p className="text-[11px]">{t('designer.properties.selectWidgetForTags')}</p>
      </div>
    )
  }

  return (
    <section className={className || 'space-y-2.5'} aria-label={t('designer.properties.binding')}>
      {/* Header */}
      {showTitle && (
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
      )}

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

      {/* Bindings List: paged, so a widget with 1000 bindings mounts only one page of rows. */}
      {bindings.length > 0 && (
        <div className="space-y-1.5">
          {bindings.length > BINDINGS_PAGE_SIZE && (
            <Input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder={t('designer.properties.searchBindingPlaceholder')}
              aria-label={t('designer.properties.searchBindingPlaceholder')}
              startIcon={<Search size={13} />}
              className="h-7 rounded-lg text-xs"
            />
          )}
          {pageEntries.map(({ binding, index }) => (
            <BindingRow
              key={binding.id ?? `${binding.tagId}-${binding.property}-${index}`}
              binding={binding}
              index={index}
              tags={tags}
              availableProperties={availableProperties}
              disabled={disabled}
              onUpdate={updateBinding}
              onRemove={removeBinding}
            />
          ))}
          {filteredEntries.length === 0 && (
            <p className="px-1 text-[11px] text-muted-foreground">{t('designer.properties.noMatchingTags')}</p>
          )}
          {pageCount > 1 && (
            <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-muted-foreground">
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                aria-label={t('pagination.previous')}
                title={t('pagination.previous')}
                disabled={safePage === 0}
                onClick={() => setPage(safePage - 1)}
              >
                <ChevronLeft size={13} />
              </Button>
              <span className="font-mono">
                {t('pagination.showingSimple', {
                  from: safePage * BINDINGS_PAGE_SIZE + 1,
                  to: Math.min((safePage + 1) * BINDINGS_PAGE_SIZE, filteredEntries.length),
                  total: filteredEntries.length,
                })}
              </span>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                aria-label={t('pagination.next')}
                title={t('pagination.next')}
                disabled={safePage >= pageCount - 1}
                onClick={() => setPage(safePage + 1)}
              >
                <ChevronRight size={13} />
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

interface BindingRowProps {
  binding: WidgetBinding
  index: number
  tags: readonly TagOption[]
  availableProperties: string[]
  disabled: boolean
  onUpdate: (index: number, patch: Partial<WidgetBinding>) => void
  onRemove: (index: number) => void
}

const BindingRow = memo(function BindingRow({
  binding,
  index,
  tags,
  availableProperties,
  disabled,
  onUpdate,
  onRemove,
}: BindingRowProps) {
  const { t } = useTranslation()
  const transform = binding.transform ?? binding.config ?? {}
  const hasTransform = Object.keys(transform).length > 0
  const [showTransform, setShowTransform] = useState(false)
  const simulatorStatus = useSimulatorStatus()
  const overrides = useSimulatorOverrides()
  const forced = binding.tagId ? overrides.values[binding.tagId] : undefined
  return (
    <div className="space-y-2 rounded-xl border border-border/70 bg-slate-50/70 p-2.5 transition-colors hover:border-slate-300 dark:border-slate-800/80 dark:bg-slate-900/50 dark:hover:border-slate-700">
      {/* Row 1: property, mode, transform toggle and delete */}
      <div className="flex items-end gap-1.5">
        <Select
          value={binding.property ?? ''}
          onValueChange={(property) => onUpdate(index, { property })}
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
          onValueChange={(bindingType) => onUpdate(index, { bindingType: bindingType as WidgetBindingType })}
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
          variant={showTransform || hasTransform ? 'secondary' : 'ghost'}
          size="icon-xs"
          aria-label={t('designer.binding.transform')}
          aria-pressed={showTransform}
          title={t('designer.binding.transform')}
          onClick={() => setShowTransform((open) => !open)}
          className="h-7 w-7 shrink-0"
        >
          <SlidersHorizontal size={13} />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={t('designer.properties.deleteBindingIndex', { index: index + 1 })}
          title={t('designer.properties.deleteBinding')}
          onClick={() => onRemove(index)}
          disabled={disabled}
          className="h-7 w-7 shrink-0 text-muted-foreground hover:bg-rose-50 hover:text-destructive dark:hover:bg-rose-950/40"
        >
          <Trash2 size={13} />
        </Button>
      </div>

      {/* Row 2: tag. Searchable: a Radix Select with 1000+ items freezes the editor. */}
      <TagPicker
        tags={tags}
        value={binding.tagId}
        onChange={(tagId) => onUpdate(index, { tagId })}
        onClear={() => onUpdate(index, { tagId: undefined })}
        label={t('designer.properties.bindingTag')}
        disabled={disabled}
      />
      {simulatorStatus !== 'idle' && binding.tagId && binding.bindingType !== 'WRITE' && (
        <div className="flex items-end gap-1.5">
          <Input
            key={`${binding.tagId}:${String(forced ?? '')}`}
            label={t('designer.binding.forceValue')}
            hint={t('designer.binding.forceValueHint')}
            labelClassName="text-[10px]"
            containerClassName="min-w-0 flex-1"
            defaultValue={forced === undefined ? '' : String(forced)}
            placeholder="42 · true"
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur()
            }}
            onBlur={(event) => {
              const text = event.target.value.trim()
              const tagId = binding.tagId as string
              if (!text) return overrides.setValue(tagId, undefined)
              const numeric = Number(text)
              overrides.setValue(
                tagId,
                text === 'true' ? true : text === 'false' ? false : Number.isFinite(numeric) ? numeric : text,
              )
            }}
            className="h-7 rounded-lg px-2 text-xs"
          />
          {forced !== undefined && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="h-7 shrink-0 px-2 text-[10px]"
              onClick={() => overrides.setValue(binding.tagId as string, undefined)}
            >
              {t('designer.binding.releaseForce')}
            </Button>
          )}
        </div>
      )}
      {showTransform && (
        <BindingTransformEditor
          transform={transform}
          disabled={disabled}
          onChange={(next) => onUpdate(index, { transform: next, config: next })}
        />
      )}
    </div>
  )
})
