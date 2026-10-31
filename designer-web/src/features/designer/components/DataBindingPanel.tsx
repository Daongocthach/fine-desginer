import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Link2,
  MoreHorizontal,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Zap,
} from 'lucide-react'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Input } from '@/common/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/common/components/ui/toggle-group'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { useStableCallback } from '@/hooks/useStableCallback'
import { useProjectTags } from '@/features/tags/hooks'
import { cn } from '@/utils/cn'
import { useSimulatorOverrides, useSimulatorStatus } from '../hooks/useSimulatorValues'
import { BindingTransformEditor } from './BindingTransformEditor'
import { ForceValueDialog } from './ForceValueDialog'
import { TagManagerDialog } from './TagManagerDialog'
import { TagPicker } from './TagPicker'
import type { TagOption } from '../utils/tag-picker.utils'
import { bindablePropertiesOf, bindingPropertyLabel, defaultBindingPropertyOf } from '../utils/binding.utils'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { getTextTemplate } from '@/features/widgets/utils/text-template'
import { isBindingWritable, WRITABLE_CONTROL_TYPES } from '@/features/widgets/utils/binding-write.utils'
import type { DesignerTag, DesignerWidget, WidgetBinding, WidgetConfig } from '@/features/widgets/types'

export interface DataBindingPanelProps {
  projectId?: string
  widget?: DesignerWidget | null
  /** Pass already-loaded project tags to avoid a duplicate request. */
  tags?: DesignerTag[]
  onChange?: (bindings: WidgetBinding[]) => void
  disabled?: boolean
  className?: string
  /** Show the panel title (off when a surrounding group already shows it). */
  showTitle?: boolean
  onRegisterAdd?: (addFn: () => void) => void
}

const emptyTags: DesignerTag[] = []
const emptyBindings: WidgetBinding[] = []
/** Binding rows mounted at once; widgets bound to 1000 tags would otherwise mount 3000 controls. */
const BINDINGS_PAGE_SIZE = 10
/** The filter box appears once a widget has more bindings than this. */
const FILTER_THRESHOLD = 4

type BindingMode = 'READ' | 'WRITE' | 'TWO_WAY'

function hasTransform(binding: WidgetBinding): boolean {
  const transform = (binding.transform ?? binding.config ?? {}) as WidgetConfig
  return Object.entries(transform).some(([, value]) =>
    Array.isArray(value) ? value.length > 0 : value !== undefined && value !== '' && value !== null,
  )
}

/**
 * Tag bindings of one widget. Each binding is a small card: which tag, which
 * property of the widget it drives, and the direction (read / write / both).
 * Everything is editable in place; the less frequent options (value
 * transform, simulator force) sit behind a button on the card.
 */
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
  const [view, setView] = useState<{ widgetId?: string; page: number; filter: string }>({ page: 0, filter: '' })
  const currentView = view.widgetId === widgetId ? view : { widgetId, page: 0, filter: '' }
  const filter = currentView.filter
  const setFilter = (next: string) => setView({ widgetId, page: 0, filter: next })
  const setPage = (next: number) => setView({ ...currentView, widgetId, page: next })

  const [pickNewOpen, setPickNewOpen] = useState(false)
  const [transformIndex, setTransformIndex] = useState<number | null>(null)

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
      return [
        binding.property,
        binding.property ? bindingPropertyLabel(t, binding.property) : undefined,
        binding.bindingType,
        tag?.name,
        tag?.dataType,
        tag?.address,
      ].some((text) => text?.toLowerCase().includes(needle))
    })
  }, [bindings, filter, t, tagById])

  /** Properties bound by more than one row: only the last one wins at runtime. */
  const duplicateProperties = useMemo(() => {
    const seen = new Set<string>()
    const duplicates = new Set<string>()
    for (const binding of bindings) {
      if (!binding.property) continue
      if (seen.has(binding.property)) duplicates.add(binding.property)
      seen.add(binding.property)
    }
    return duplicates
  }, [bindings])

  const pageCount = Math.max(1, Math.ceil(filteredEntries.length / BINDINGS_PAGE_SIZE))
  const safePage = Math.min(currentView.page, pageCount - 1)
  const pageEntries = filteredEntries.slice(safePage * BINDINGS_PAGE_SIZE, (safePage + 1) * BINDINGS_PAGE_SIZE)

  const updateBindings = (next: WidgetBinding[]) =>
    onChange?.(next.map((binding) => ({ ...binding, widgetId: widgetId ?? binding.widgetId })))

  const updateBinding = useStableCallback((index: number, patch: Partial<WidgetBinding>) => {
    updateBindings(
      bindings.map((binding, bindingIndex) => (bindingIndex === index ? { ...binding, ...patch } : binding)),
    )
  })

  const removeBinding = useStableCallback((index: number) => {
    updateBindings(bindings.filter((_, bindingIndex) => bindingIndex !== index))
  })

  const addBindingForTag = useStableCallback((tagId: string) => {
    if (!widget) return
    // The first property that is not bound yet, so a new row rarely needs editing.
    const usedProperties = new Set(bindings.map((b) => b.property))
    const nextProp = availableProperties.find((p) => !usedProperties.has(p)) ?? defaultBindingPropertyOf(widget)
    updateBindings([
      ...bindings,
      {
        widgetId: widget.id,
        tagId,
        property: nextProp,
        bindingType: 'READ',
        transform: {},
      },
    ])
    setView({ widgetId, page: Math.floor(bindings.length / BINDINGS_PAGE_SIZE), filter: '' })
  })

  const addBinding = useStableCallback(() => {
    if (!widget) return
    if (projectId) {
      setPickNewOpen(true)
      return
    }
    const firstTag = tags[0]
    if (!firstTag) return
    addBindingForTag(firstTag.id)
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
        <p className="text-2xs">{t('designer.properties.selectWidgetForTags')}</p>
      </div>
    )
  }

  const canAdd = !disabled && tags.length > 0
  const addPicker = (
    <TagPicker
      projectId={projectId}
      tags={tags}
      disabled={!canAdd}
      onChange={addBindingForTag}
      trigger={
        <SimpleTooltip content={t('designer.binding.addHint')}>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={!canAdd}
            aria-label={t('designer.properties.addBinding')}
            className="h-7 gap-1 px-2 text-xs text-primary hover:text-primary"
          >
            <Plus size={13} aria-hidden="true" />
            {t('designer.binding.add')}
          </Button>
        </SimpleTooltip>
      }
    />
  )

  return (
    <div className={className || 'space-y-2'} aria-label={t('designer.properties.binding')}>
      {projectId && (
        <TagManagerDialog
          projectId={projectId}
          open={pickNewOpen}
          onOpenChange={setPickNewOpen}
          onPickTag={(tag) => {
            addBindingForTag(tag.id)
            setPickNewOpen(false)
          }}
        />
      )}
      <div className="flex min-h-7 items-center justify-between gap-2">
        {showTitle ? (
          <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-foreground">
            <Link2 size={13} aria-hidden="true" className="shrink-0 text-muted-foreground" />
            <span className="truncate">{t('designer.binding.listTitle')}</span>
            {bindings.length > 0 && (
              <Badge
                variant="secondary"
                shape="pill"
                size="sm"
                className="border-transparent bg-primary/15 font-mono leading-4 text-primary"
              >
                {bindings.length}
              </Badge>
            )}
          </span>
        ) : (
          <span />
        )}
        {addPicker}
      </div>

      {loading && (
        <p className="animate-pulse text-2xs text-muted-foreground">{t('designer.properties.loadingTags')}</p>
      )}
      {error && (
        <Alert variant="destructive" className="rounded-md p-2">
          <AlertDescription className="text-2xs">{error}</AlertDescription>
        </Alert>
      )}

      {bindings.length > FILTER_THRESHOLD && (
        <Input
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={t('designer.binding.filterBindings')}
          aria-label={t('designer.properties.searchBindingPlaceholder')}
          startIcon={<Search size={13} />}
          className="h-8 text-xs"
        />
      )}

      {bindings.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 px-4 py-5 text-center">
          <span className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Link2 size={15} aria-hidden="true" />
          </span>
          <p className="text-xs font-semibold text-foreground">{t('designer.binding.emptyTitle')}</p>
          {!loading && tags.length === 0 && (
            <p className="max-w-56 text-2xs leading-relaxed text-muted-foreground">{t('designer.binding.noTags')}</p>
          )}
        </div>
      ) : pageEntries.length === 0 ? (
        <p className="py-4 text-center text-xs text-muted-foreground">{t('designer.properties.noMatchingTags')}</p>
      ) : (
        <ul className="space-y-1.5">
          {pageEntries.map(({ binding, index }) => (
            <BindingCard
              projectId={projectId}
              key={binding.id ?? `${binding.tagId}-${binding.property}-${index}`}
              widget={widget}
              binding={binding}
              index={index}
              tags={tags}
              tagById={tagById}
              availableProperties={availableProperties}
              duplicate={Boolean(binding.property && duplicateProperties.has(binding.property))}
              disabled={disabled}
              onUpdate={updateBinding}
              onRemove={removeBinding}
              onOpenTransform={setTransformIndex}
            />
          ))}
        </ul>
      )}

      {pageCount > 1 && (
        <div className="flex items-center justify-between gap-2 pt-0.5 text-2xs text-muted-foreground">
          <SimpleTooltip content={t('pagination.previous')}>
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              aria-label={t('pagination.previous')}
              disabled={safePage === 0}
              onClick={() => setPage(safePage - 1)}
            >
              <ChevronLeft size={13} />
            </Button>
          </SimpleTooltip>
          <span className="font-mono">
            {t('pagination.showingSimple', {
              from: safePage * BINDINGS_PAGE_SIZE + 1,
              to: Math.min((safePage + 1) * BINDINGS_PAGE_SIZE, filteredEntries.length),
              total: filteredEntries.length,
            })}
          </span>
          <SimpleTooltip content={t('pagination.next')}>
            <Button
              type="button"
              variant="outline"
              size="icon-xs"
              aria-label={t('pagination.next')}
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage(safePage + 1)}
            >
              <ChevronRight size={13} />
            </Button>
          </SimpleTooltip>
        </div>
      )}

      <Dialog open={transformIndex !== null} onOpenChange={(open) => !open && setTransformIndex(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('designer.binding.transform')}</DialogTitle>
          </DialogHeader>
          {transformIndex !== null && bindings[transformIndex] && (
            <div className="pt-2">
              <BindingTransformEditor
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

interface BindingCardProps {
  projectId?: string
  widget: DesignerWidget
  binding: WidgetBinding
  index: number
  tags: readonly TagOption[]
  tagById: Map<string, TagOption>
  availableProperties: string[]
  duplicate: boolean
  disabled: boolean
  onUpdate: (index: number, patch: Partial<WidgetBinding>) => void
  onRemove: (index: number) => void
  onOpenTransform: (index: number) => void
}

const BindingCard = memo(function BindingCard({
  projectId,
  widget,
  binding,
  index,
  tags,
  tagById,
  availableProperties,
  duplicate,
  disabled,
  onUpdate,
  onRemove,
  onOpenTransform,
}: BindingCardProps) {
  const { t } = useTranslation()
  const tag = binding.tagId ? tagById.get(binding.tagId) : undefined
  const tagName = tag?.name ?? binding.tagId ?? '—'
  const simulatorStatus = useSimulatorStatus()
  const overrides = useSimulatorOverrides()
  const forced = binding.tagId ? overrides.values[binding.tagId] : undefined
  const [forceDialogOpen, setForceDialogOpen] = useState(false)
  const number = index + 1

  const widgetType = widget.type.toUpperCase()
  const isWritableType = WRITABLE_CONTROL_TYPES.includes(widgetType)
  const isValueProp = binding.property === 'value'
  const tagAccess = tag?.access?.toUpperCase()
  const isTagWritable = tagAccess === undefined || tagAccess === 'WRITE' || tagAccess === 'READ_WRITE'
  const canWriteMode = isWritableType && isValueProp && isTagWritable
  const writeDisabledReason =
    !isWritableType || !isValueProp
      ? t('designer.binding.writeNotSupported')
      : !isTagWritable
        ? t('designer.binding.tagReadOnly')
        : undefined
  const mode = (binding.bindingType ?? 'READ') as BindingMode
  const writesWithRules = !isBindingWritable(binding) && (mode === 'WRITE' || mode === 'TWO_WAY')
  const transformed = hasTransform(binding)
  const canForce = simulatorStatus !== 'idle' && Boolean(binding.tagId) && mode !== 'WRITE'

  // Properties of the widget, plus the current one if it is not in the list (older bindings).
  const properties =
    binding.property && !availableProperties.includes(binding.property)
      ? [...availableProperties, binding.property]
      : availableProperties
  const propertyLabel = binding.property ? bindingPropertyLabel(t, binding.property) : '—'

  const modes: Array<{ value: BindingMode; label: string; icon: typeof ArrowDown; enabled: boolean }> = [
    { value: 'READ', label: t('designer.properties.bindingRead'), icon: ArrowDown, enabled: true },
    { value: 'WRITE', label: t('designer.properties.bindingWrite'), icon: ArrowUp, enabled: canWriteMode },
    { value: 'TWO_WAY', label: t('designer.properties.bindingTwoWay'), icon: ArrowLeftRight, enabled: canWriteMode },
  ]

  return (
    <li className="group space-y-1.5 rounded-lg border border-border/80 bg-card p-2 transition-colors hover:border-border">
      <ForceValueDialog
        open={forceDialogOpen}
        tagName={tagName}
        initialValue={forced === undefined ? '' : String(forced)}
        onOpenChange={setForceDialogOpen}
        onSubmit={(value) => {
          if (!binding.tagId) return
          if (value === undefined) {
            overrides.setValue(binding.tagId, undefined)
            return
          }
          const num = Number(value)
          overrides.setValue(
            binding.tagId,
            value === 'true' ? true : value === 'false' ? false : Number.isFinite(num) ? num : value,
          )
        }}
      />

      {/* Row 1: the tag (searchable picker) and delete */}
      <div className="flex items-center gap-1">
        <TagPicker
          projectId={projectId}
          tags={tags}
          value={binding.tagId}
          disabled={disabled}
          ariaLabel={t('designer.binding.tagOf', { index: number })}
          onChange={(tagId) => onUpdate(index, { tagId })}
          className="min-w-0 flex-1"
        />
        <SimpleTooltip content={t('designer.properties.deleteBinding')}>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('designer.properties.deleteBindingIndex', { index: number })}
            onClick={() => onRemove(index)}
            disabled={disabled}
            className="h-8 w-7 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 size={13} />
          </Button>
        </SimpleTooltip>
      </div>

      {/* Row 2: property → direction, then the extra options */}
      <div className="flex items-center gap-1">
        <DropdownMenu modal={false}>
          <SimpleTooltip content={duplicate ? t('designer.binding.duplicateProperty') : binding.property}>
            <DropdownMenuTrigger asChild disabled={disabled}>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                aria-label={t('designer.binding.propertyOf', { index: number })}
                className={cn(
                  'h-7 min-w-0 flex-1 justify-between gap-1 bg-muted/60 px-2 text-2xs font-medium text-foreground hover:bg-muted active:scale-100',
                  duplicate && 'bg-warning/10 text-warning ring-1 ring-warning/40',
                )}
              >
                <span className="truncate">{propertyLabel}</span>
                <ChevronDown size={12} aria-hidden="true" className="shrink-0 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
          </SimpleTooltip>
          <DropdownMenuContent align="start" className="max-h-64 w-48 overflow-y-auto text-xs">
            {properties.map((prop) => (
              <DropdownMenuItem key={prop} onSelect={() => onUpdate(index, { property: prop })}>
                <Check className={cn('mr-1.5 h-3.5 w-3.5 text-primary', prop !== binding.property && 'invisible')} />
                <span className="flex-1 truncate">{bindingPropertyLabel(t, prop)}</span>
                <span className="ml-2 font-mono text-3xs text-muted-foreground">{prop}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <ToggleGroup
          type="single"
          value={mode}
          onValueChange={(value) => value && onUpdate(index, { bindingType: value as BindingMode })}
          aria-label={t('designer.binding.modeOf', { index: number })}
          className="h-7 shrink-0 gap-0.5 rounded-md bg-muted/60 p-0.5"
        >
          {modes.map(({ value, label, icon: Icon, enabled }) => {
            const active = mode === value
            const title = enabled ? label : `${label} — ${writeDisabledReason ?? ''}`
            return (
              <SimpleTooltip key={value} content={title}>
                <span className="inline-flex">
                  <ToggleGroupItem
                    value={value}
                    aria-label={label}
                    disabled={disabled || (!enabled && !active)}
                    className={cn(
                      'h-6 w-7 min-w-0 px-0 text-muted-foreground hover:bg-transparent hover:text-foreground',
                      'data-[state=on]:bg-background data-[state=on]:text-primary data-[state=on]:shadow-xs data-[state=on]:hover:bg-background data-[state=on]:hover:text-primary',
                    )}
                  >
                    <Icon size={12} aria-hidden="true" />
                  </ToggleGroupItem>
                </span>
              </SimpleTooltip>
            )
          })}
        </ToggleGroup>

        <DropdownMenu modal={false}>
          <SimpleTooltip content={t('designer.binding.moreOf', { index: number })}>
            <DropdownMenuTrigger asChild disabled={disabled}>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('designer.binding.moreOf', { index: number })}
                className={cn(
                  'relative h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground',
                  transformed && 'text-primary',
                )}
              >
                {transformed ? <SlidersHorizontal size={13} /> : <MoreHorizontal size={14} />}
                {forced !== undefined && (
                  <span aria-hidden="true" className="absolute right-0.5 top-0.5 size-1.5 rounded-full bg-warning" />
                )}
              </Button>
            </DropdownMenuTrigger>
          </SimpleTooltip>
          <DropdownMenuContent align="end" className="w-52 text-xs">
            <DropdownMenuItem onSelect={() => onOpenTransform(index)}>
              <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
              <span className="flex-1">{t('designer.binding.transform')}</span>
              {transformed && <Check className="h-3.5 w-3.5 text-primary" />}
            </DropdownMenuItem>
            {canForce && (
              <DropdownMenuItem onSelect={() => setForceDialogOpen(true)}>
                <Zap className="mr-1.5 h-3.5 w-3.5" />
                <span className="flex-1">{t('designer.binding.forceValue')}</span>
                {forced !== undefined && <span className="font-mono text-3xs">{String(forced)}</span>}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => onRemove(index)}>
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              {t('designer.properties.deleteBinding')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {writesWithRules && (
        <p className="px-0.5 text-3xs leading-snug text-warning">{t('designer.binding.writeWithRules')}</p>
      )}
    </li>
  )
})
