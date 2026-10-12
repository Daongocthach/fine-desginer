import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, ChevronLeft, ChevronRight, MoreVertical, Plus, Search, SlidersHorizontal, Trash2 } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { Input } from '@/common/components/ui/input'
import { useStableCallback } from '@/hooks/useStableCallback'
import { useProjectTags } from '@/features/tags/hooks'
import { useSimulatorOverrides, useSimulatorStatus } from '../hooks/useSimulatorValues'
import { BindingTransformEditor } from './BindingTransformEditor'
import { ForceValueDialog } from './ForceValueDialog'
import type { TagOption } from '../utils/tag-picker.utils'
import { bindablePropertiesOf, defaultBindingPropertyOf } from '../utils/binding.utils'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import { getTextTemplate } from '@/features/widgets/utils/text-template'
import { isBindingWritable, WRITABLE_CONTROL_TYPES } from '@/features/widgets/utils/binding-write.utils'
import type { DesignerTag, DesignerWidget, WidgetBinding } from '@/features/widgets/types'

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
  showTitle = false,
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

  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [addFilter, setAddFilter] = useState('')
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
      return [binding.property, binding.bindingType, tag?.name, tag?.dataType, tag?.address].some((text) =>
        text?.toLowerCase().includes(needle),
      )
    })
  }, [bindings, filter, tagById])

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

  const filteredAddTags = useMemo(() => {
    const q = addFilter.trim().toLowerCase()
    if (!q) return tags
    return tags.filter((tag) => tag.name.toLowerCase().includes(q) || tag.address?.toLowerCase().includes(q))
  }, [addFilter, tags])

  if (!widget) {
    return (
      <div className={className || 'space-y-1 text-xs text-muted-foreground'}>
        <span className="font-semibold text-foreground">{t('designer.properties.binding')}</span>
        <p className="text-[11px]">{t('designer.properties.selectWidgetForTags')}</p>
      </div>
    )
  }

  return (
    <div className={className || 'space-y-3'} aria-label={t('designer.properties.binding')}>
      {showTitle && (
        <div>
          <span className="text-base font-bold text-foreground">{t('designer.binding.title')}</span>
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

      {/* Table of variables */}
      <div className="rounded-xl border border-border/80 bg-card overflow-hidden shadow-xs">
        {/* Table Search Toolbar */}
        <div className="p-2 border-b border-border/70 bg-muted/20">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
            <Input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder={t('designer.binding.searchTagPlaceholder')}
              aria-label={t('designer.properties.searchBindingPlaceholder')}
              className="h-8 pl-8 pr-2.5 text-xs rounded-lg border-border/70 bg-background focus-visible:bg-background"
            />
          </div>
        </div>

        {/* Table Header */}
        <div className="grid grid-cols-[1fr_84px_36px] items-center border-b border-border/70 bg-muted/40 px-3.5 py-2 text-xs font-semibold text-muted-foreground select-none">
          <div>{t('designer.binding.columnName')}</div>
          <div>{t('designer.binding.columnDataType')}</div>
          <div></div>
        </div>

        {/* Table Body */}
        {pageEntries.length > 0 ? (
          <div className="divide-y divide-border/40 max-h-[320px] overflow-y-auto">
            {pageEntries.map(({ binding, index }) => (
              <BindingTableRow
                key={binding.id ?? `${binding.tagId}-${binding.property}-${index}`}
                widget={widget}
                binding={binding}
                index={index}
                tags={tags}
                tagById={tagById}
                availableProperties={availableProperties}
                disabled={disabled}
                onUpdate={updateBinding}
                onRemove={removeBinding}
                onOpenTransform={(idx) => setTransformIndex(idx)}
              />
            ))}
          </div>
        ) : (
          <div className="py-8 text-center text-xs text-muted-foreground px-4 space-y-2">
            <p>
              {filteredEntries.length === 0 && bindings.length > 0
                ? t('designer.properties.noMatchingTags')
                : 'Chưa có biến nào được liên kết.'}
            </p>
            {tags.length > 0 && bindings.length === 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setAddDialogOpen(true)}
                disabled={disabled}
                className="text-xs h-7 gap-1"
              >
                <Plus size={12} /> {t('designer.properties.addBinding')}
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Pagination Controls */}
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

      {/* Add Variable Dialog */}
      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('designer.binding.addDialogTitle')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 pt-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={addFilter}
                onChange={(e) => setAddFilter(e.target.value)}
                placeholder={t('designer.binding.addDialogSearch')}
                className="h-9 pl-9 text-xs"
              />
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-border/40 rounded-lg border border-border/70">
              {filteredAddTags.length > 0 ? (
                filteredAddTags.map((tag) => (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => {
                      addBindingForTag(tag.id)
                      setAddDialogOpen(false)
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 text-xs hover:bg-accent/60 text-left transition-colors"
                  >
                    <div>
                      <p className="font-medium text-foreground">{tag.name}</p>
                      <p className="text-[10px] text-muted-foreground font-mono">{tag.address ?? ''}</p>
                    </div>
                    <span className="text-[11px] font-mono text-muted-foreground">{tag.dataType ?? 'Float'}</span>
                  </button>
                ))
              ) : (
                <p className="p-4 text-center text-xs text-muted-foreground">{t('designer.binding.noMatchingTag')}</p>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Transform Editor Dialog */}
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
                onChange={(next) => updateBinding(transformIndex, { transform: next, config: next })}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

interface BindingTableRowProps {
  widget?: DesignerWidget | null
  binding: WidgetBinding
  index: number
  tags: readonly TagOption[]
  tagById: Map<string, TagOption>
  availableProperties: string[]
  disabled: boolean
  onUpdate: (index: number, patch: Partial<WidgetBinding>) => void
  onRemove: (index: number) => void
  onOpenTransform: (index: number) => void
}

const BindingTableRow = memo(function BindingTableRow({
  widget,
  binding,
  index,
  tagById,
  availableProperties,
  disabled,
  onUpdate,
  onRemove,
  onOpenTransform,
}: BindingTableRowProps) {
  const { t } = useTranslation()
  const tag = binding.tagId ? tagById.get(binding.tagId) : undefined
  const tagName = tag?.name ?? binding.tagId ?? '—'
  const dataType = tag?.dataType ?? 'Float'
  const simulatorStatus = useSimulatorStatus()
  const overrides = useSimulatorOverrides()
  const forced = binding.tagId ? overrides.values[binding.tagId] : undefined
  const [forceDialogOpen, setForceDialogOpen] = useState(false)

  const widgetType = widget?.type?.toUpperCase() ?? ''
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

  const hasRulesOrFormat = !isBindingWritable(binding)

  return (
    <div className="group relative grid grid-cols-[1fr_84px_36px] items-center px-3.5 py-2 text-xs hover:bg-muted/30 transition-colors">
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
      {/* Tên biến */}
      <div className="min-w-0 pr-2">
        <span className="font-medium text-foreground truncate block text-xs" title={tagName}>
          {tagName}
        </span>
        {binding.property && (
          <span className="text-[10px] text-muted-foreground block truncate">
            {binding.property} • {binding.bindingType ?? 'READ'}
          </span>
        )}
      </div>

      {/* Kiểu dữ liệu */}
      <div className="text-muted-foreground truncate text-xs font-mono">{dataType}</div>

      {/* Hành động */}
      <div className="flex items-center justify-end">
        {/* Hidden/hover delete button for accessibility and quick delete */}
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={t('designer.properties.deleteBindingIndex', { index: index + 1 })}
          title={t('designer.properties.deleteBinding')}
          onClick={() => onRemove(index)}
          disabled={disabled}
          className="h-6 w-6 text-muted-foreground hover:bg-rose-50 hover:text-destructive dark:hover:bg-rose-950/40 opacity-0 group-hover:opacity-100 transition-opacity absolute right-9"
        >
          <Trash2 size={12} />
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={disabled}
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
            >
              <MoreVertical size={14} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52 text-xs">
            {/* Thuộc tính */}
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <span>{t('designer.binding.propertyLabel')}</span>
                <span className="ml-1.5 font-semibold text-primary truncate max-w-24">{binding.property}</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="text-xs max-h-48 overflow-y-auto">
                {availableProperties.map((prop) => (
                  <DropdownMenuItem key={prop} onClick={() => onUpdate(index, { property: prop })}>
                    {prop === binding.property && <Check className="mr-1.5 h-3.5 w-3.5 text-primary" />}
                    {prop}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>

            {/* Chế độ */}
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <span>{t('designer.binding.modeLabel')}</span>
                <span className="ml-1.5 font-semibold text-primary">{binding.bindingType ?? 'READ'}</span>
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="text-xs">
                <DropdownMenuItem onClick={() => onUpdate(index, { bindingType: 'READ' })}>
                  {binding.bindingType === 'READ' && <Check className="mr-1.5 h-3.5 w-3.5 text-primary" />}
                  {t('designer.properties.bindingRead')}
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={!canWriteMode}
                  title={writeDisabledReason}
                  onClick={() => onUpdate(index, { bindingType: 'WRITE' })}
                >
                  {binding.bindingType === 'WRITE' && <Check className="mr-1.5 h-3.5 w-3.5 text-primary" />}
                  {t('designer.properties.bindingWrite')}
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={!canWriteMode}
                  title={writeDisabledReason}
                  onClick={() => onUpdate(index, { bindingType: 'TWO_WAY' })}
                >
                  {binding.bindingType === 'TWO_WAY' && <Check className="mr-1.5 h-3.5 w-3.5 text-primary" />}
                  {t('designer.properties.bindingTwoWay')}
                </DropdownMenuItem>
                {hasRulesOrFormat && (binding.bindingType === 'WRITE' || binding.bindingType === 'TWO_WAY') && (
                  <div className="px-2 py-1.5 text-[10px] text-amber-600 dark:text-amber-400">
                    {t('designer.binding.writeWithRules')}
                  </div>
                )}
              </DropdownMenuSubContent>
            </DropdownMenuSub>

            {/* Chuyển đổi dữ liệu */}
            <DropdownMenuItem onClick={() => onOpenTransform(index)}>
              <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
              {t('designer.binding.transform')}
            </DropdownMenuItem>

            {/* Simulator Force Value */}
            {simulatorStatus !== 'idle' && binding.tagId && binding.bindingType !== 'WRITE' && (
              <DropdownMenuItem
                onClick={() => {
                  setForceDialogOpen(true)
                }}
              >
                {t('designer.binding.forceValue')}
              </DropdownMenuItem>
            )}

            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => onRemove(index)}>
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              {t('designer.properties.deleteBinding')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
})
