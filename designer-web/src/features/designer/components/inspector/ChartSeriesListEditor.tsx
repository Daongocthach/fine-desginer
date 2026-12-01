import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Copy,
  Ellipsis,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  Trash2,
} from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/common/components/ui/collapsible'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { Input } from '@/common/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { useProjectTags } from '@/features/tags/hooks'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import type { ChartSeriesConfig, ChartSeriesStrokeStyle } from '@/features/widgets/types/chart.types'
import {
  DEFAULT_SERIES_COLORS,
  FOCUS_CHART_SERIES_EVENT,
  isPieChartType,
  seriesLabel,
  type FocusChartSeriesDetail,
} from '@/features/widgets/utils/chart-series.utils'
import { useInspectorSection } from '../../hooks/useInspectorSections'
import { TagManagerDialog } from '../TagManagerDialog'
import { TagSearchCommand } from '../text-template/TagSearchCommand'
import { TagTokenDetails } from './TagTokenDetails'
import { TAG_TOKEN_CLASS_NAME } from '../../constants/inspector.constants'
import { INSPECTOR_FIELD_CLASS } from './inspector-styles'
import { paintToCss } from '@/common/utils/color-paint.utils'
import { ColorControl, NumberControl, SegmentedControl } from './InspectorControls'
import { cn } from '@/utils/cn'

interface ChartSeriesListEditorProps {
  series: ChartSeriesConfig[]
  /**
   * New series list. `historyKey` names the edit (e.g. `name:<id>`): consecutive
   * edits with the same key form one undo step.
   */
  onChange: (series: ChartSeriesConfig[], historyKey?: string) => void
  projectId?: string
  chartType: string
  /** Widget being edited: the canvas selects one of its series through `FOCUS_CHART_SERIES_EVENT`. */
  widgetId?: string
}

function newSeriesId(index: number): string {
  return `series_${Date.now().toString(36)}_${index}`
}

/**
 * Series (or pie slices) of a chart. Each row: drag handle, colour swatch,
 * name (what the legend shows) and a ⋯ menu; below it the tag and, on
 * demand, the details of the series.
 */
export function ChartSeriesListEditor({
  series,
  onChange,
  projectId,
  chartType,
  widgetId,
}: ChartSeriesListEditorProps) {
  const { t } = useTranslation()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [highlightedId, setHighlightedId] = useState<string | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dropId, setDropId] = useState<string | null>(null)
  const pendingFocusRef = useRef<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [, setContentOpen] = useInspectorSection('design.content', true)
  const query = useProjectTags(projectId)
  const tags = useMemo(
    () => (query.data ?? []).filter((tag) => tagBelongsToProject(tag, projectId)),
    [projectId, query.data],
  )

  const upper = chartType.toUpperCase()
  const isScatter = upper === 'SCATTER_CHART'
  const isLineOrArea = upper === 'REALTIME_TREND' || upper === 'AREA_CHART' || chartType === 'line'
  const isPie = isPieChartType(upper)
  const kind = isPie ? 'slice' : 'series'

  // A legend item clicked on the canvas: show its row.
  useEffect(() => {
    if (!widgetId) return
    let timer: number | undefined
    const handleFocus = (event: Event) => {
      const detail = (event as CustomEvent<FocusChartSeriesDetail>).detail
      if (!detail || detail.widgetId !== widgetId) return
      setContentOpen(true)
      setHighlightedId(detail.seriesId)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setHighlightedId(null), 1600)
      window.requestAnimationFrame(() => {
        listRef.current
          ?.querySelector(`[data-series-row="${CSS.escape(detail.seriesId)}"]`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      })
    }
    window.addEventListener(FOCUS_CHART_SERIES_EVENT, handleFocus)
    return () => {
      window.removeEventListener(FOCUS_CHART_SERIES_EVENT, handleFocus)
      window.clearTimeout(timer)
    }
    // `setContentOpen` is recreated on each render; the listener only needs the latest widget.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [widgetId])

  // Focus the name of a series just added with Enter / the add button.
  useEffect(() => {
    const id = pendingFocusRef.current
    if (!id) return
    pendingFocusRef.current = null
    listRef.current?.querySelector<HTMLInputElement>(`[data-series-name="${CSS.escape(id)}"]`)?.focus()
  }, [series])

  const updateItem = (index: number, patch: Partial<ChartSeriesConfig>, historyKey?: string) => {
    onChange(
      series.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
      historyKey,
    )
  }

  const moveItem = (from: number, to: number) => {
    if (from === to || to < 0 || to >= series.length) return
    const next = [...series]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    onChange(next)
  }

  const removeItem = (index: number) => onChange(series.filter((_, idx) => idx !== index))

  const duplicateItem = (index: number) => {
    const source = series[index]
    const copy: ChartSeriesConfig = {
      ...source,
      id: newSeriesId(series.length + 1),
      name: t('designer.inspector.series.copyName', { name: seriesLabel(source, index, t, kind) }),
      tagId: undefined,
      xTagId: undefined,
      yTagId: undefined,
    }
    const next = [...series]
    next.splice(index + 1, 0, copy)
    pendingFocusRef.current = copy.id
    onChange(next)
  }

  const addSeries = () => {
    const created: ChartSeriesConfig = {
      id: newSeriesId(series.length + 1),
      name: '',
      color: DEFAULT_SERIES_COLORS[series.length % DEFAULT_SERIES_COLORS.length],
      visible: true,
      lineStyle: 'solid',
      ...(isPie ? { staticValue: 10 } : {}),
    }
    pendingFocusRef.current = created.id
    onChange([...series, created])
  }

  const handleNameKeyDown = (event: KeyboardEvent<HTMLInputElement>, index: number) => {
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault()
      const target = index + (event.key === 'ArrowUp' ? -1 : 1)
      const id = series[index].id
      moveItem(index, target)
      pendingFocusRef.current = id
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      // Enter in the last name adds the next series, so a list is typed in one go.
      if (index === series.length - 1 && event.currentTarget.value.trim()) addSeries()
      else event.currentTarget.blur()
    }
    if (event.key === 'Escape') event.currentTarget.blur()
  }

  const dragProps = (index: number, id: string) => ({
    onDragOver: (event: DragEvent) => {
      if (!dragId || dragId === id) return
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
      setDropId(id)
    },
    onDragLeave: () => setDropId((current) => (current === id ? null : current)),
    onDrop: (event: DragEvent) => {
      event.preventDefault()
      const from = series.findIndex((item) => item.id === dragId)
      if (from >= 0) moveItem(from, index)
      setDragId(null)
      setDropId(null)
    },
  })

  return (
    <div className="flex flex-col gap-2">
      <div ref={listRef} className="flex flex-col gap-1.5">
        {series.length === 0 && (
          <p className="rounded-lg border border-dashed border-border/70 px-3 py-4 text-center text-2xs text-muted-foreground">
            {t('designer.inspector.series.empty')}
          </p>
        )}
        {series.map((item, idx) => {
          const label = seriesLabel(item, idx, t, kind)
          const isExpanded = expandedId === item.id
          const hidden = item.visible === false
          const tag = tags.find((entry) => entry.id === item.tagId)
          const isMissingTag = Boolean(item.tagId && !tag && !query.isLoading)
          const hasDetails = isLineOrArea || (isPie && !item.tagId)

          return (
            <Collapsible
              key={item.id}
              asChild
              open={isExpanded && hasDetails}
              onOpenChange={(open) => setExpandedId(open ? item.id : null)}
            >
              <div
                data-series-row={item.id}
                {...dragProps(idx, item.id)}
                className={cn(
                  'group/series flex flex-col gap-1.5 rounded-lg border bg-field/30 p-1.5 transition-[border-color,box-shadow,opacity]',
                  dropId === item.id ? 'border-primary' : 'border-border/60',
                  highlightedId === item.id && 'border-primary ring-2 ring-primary/25',
                  dragId === item.id && 'opacity-50',
                )}
              >
                <div className="flex min-w-0 items-center gap-1">
                  <SimpleTooltip content={t('designer.inspector.series.drag', { name: label })}>
                    <span
                      role="button"
                      tabIndex={-1}
                      draggable
                      aria-label={t('designer.inspector.series.drag', { name: label })}
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = 'move'
                        event.dataTransfer.setData('text/plain', item.id)
                        setDragId(item.id)
                      }}
                      onDragEnd={() => {
                        setDragId(null)
                        setDropId(null)
                      }}
                      className="flex h-8.5 w-4 shrink-0 cursor-grab items-center justify-center text-muted-foreground/50 hover:text-foreground active:cursor-grabbing"
                    >
                      <GripVertical size={13} />
                    </span>
                  </SimpleTooltip>

                  <SeriesColorButton
                    label={t('designer.inspector.series.color', { name: label })}
                    color={item.color}
                    onChange={(color) => updateItem(idx, { color }, `color:${item.id}`)}
                  />

                  <div className="relative min-w-0 flex-1">
                    <Input
                      enableSymbols
                      data-series-name={item.id}
                      aria-label={t(isPie ? 'designer.inspector.series.sliceName' : 'designer.inspector.series.name', {
                        n: idx + 1,
                      })}
                      value={item.name}
                      placeholder={seriesLabel({ name: '' }, idx, t, kind)}
                      onChange={(event) => updateItem(idx, { name: event.target.value }, `name:${item.id}`)}
                      onKeyDown={(event) => handleNameKeyDown(event, idx)}
                      className={cn(INSPECTOR_FIELD_CLASS, 'px-2.5 font-medium', hidden && 'text-muted-foreground')}
                    />
                  </div>

                  {hidden && (
                    <SimpleTooltip content={t('designer.inspector.series.show')}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="h-8.5 w-7 shrink-0 text-muted-foreground"
                        onClick={() => updateItem(idx, { visible: true })}
                        aria-label={t('designer.inspector.series.show')}
                      >
                        <EyeOff size={13} />
                      </Button>
                    </SimpleTooltip>
                  )}

                  <DropdownMenu>
                    <SimpleTooltip content={t('designer.inspector.series.more', { name: label })}>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="h-8.5 w-7 shrink-0 text-muted-foreground"
                          aria-label={t('designer.inspector.series.more', { name: label })}
                        >
                          <Ellipsis size={14} />
                        </Button>
                      </DropdownMenuTrigger>
                    </SimpleTooltip>
                    <DropdownMenuContent align="end" className="min-w-40 text-xs">
                      <DropdownMenuItem onSelect={() => updateItem(idx, { visible: hidden })}>
                        {hidden ? <Eye size={13} /> : <EyeOff size={13} />}
                        {hidden ? t('designer.inspector.series.show') : t('designer.inspector.series.hide')}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => duplicateItem(idx)}>
                        <Copy size={13} />
                        {t('designer.inspector.series.duplicate')}
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={idx === 0} onSelect={() => moveItem(idx, idx - 1)}>
                        <ArrowUp size={13} />
                        {t('designer.inspector.series.moveUp')}
                      </DropdownMenuItem>
                      <DropdownMenuItem disabled={idx === series.length - 1} onSelect={() => moveItem(idx, idx + 1)}>
                        <ArrowDown size={13} />
                        {t('designer.inspector.series.moveDown')}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onSelect={() => removeItem(idx)}
                      >
                        <Trash2 size={13} />
                        {t('designer.inspector.series.remove')}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>

                <div className="flex min-w-0 items-center gap-1 pl-5">
                  <SeriesTagPicker
                    label={isScatter ? t('designer.inspector.series.yTag') : t('designer.inspector.series.tag')}
                    tagId={item.tagId}
                    tag={tag}
                    tags={tags}
                    projectId={projectId}
                    isLoading={query.isLoading}
                    error={query.error ? t('designer.textTemplate.loadTagsError') : null}
                    onRetry={() => void query.refetch()}
                    onSelect={(picked) => updateItem(idx, { tagId: picked.id })}
                    onUnbind={() => updateItem(idx, { tagId: undefined })}
                  />
                  {isMissingTag && (
                    <SimpleTooltip content={t('designer.binding.tagNotFound')}>
                      <span role="img" aria-label={t('designer.binding.tagNotFound')} className="shrink-0 text-warning">
                        <AlertCircle size={13} />
                      </span>
                    </SimpleTooltip>
                  )}
                  {hasDetails && (
                    <SimpleTooltip content={t('designer.inspector.series.details', { name: label })}>
                      <CollapsibleTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          className="h-7 w-7 shrink-0 text-muted-foreground"
                          aria-label={t('designer.inspector.series.details', { name: label })}
                        >
                          <ChevronDown size={13} className={cn('transition-transform', !isExpanded && '-rotate-90')} />
                        </Button>
                      </CollapsibleTrigger>
                    </SimpleTooltip>
                  )}
                </div>

                {isScatter && (
                  <div className="flex min-w-0 items-center gap-1 pl-5">
                    <SeriesTagPicker
                      label={t('designer.inspector.series.xTag')}
                      tagId={item.xTagId}
                      tag={tags.find((entry) => entry.id === item.xTagId)}
                      tags={tags}
                      projectId={projectId}
                      isLoading={query.isLoading}
                      error={query.error ? t('designer.textTemplate.loadTagsError') : null}
                      onRetry={() => void query.refetch()}
                      onSelect={(picked) => updateItem(idx, { xTagId: picked.id })}
                      onUnbind={() => updateItem(idx, { xTagId: undefined })}
                    />
                  </div>
                )}

                {hasDetails && (
                  <CollapsibleContent className="flex flex-col gap-2 border-t border-border/40 pt-2 pl-5">
                    {isPie && !item.tagId && (
                      <NumberControl
                        label={t('designer.properties.value')}
                        value={item.staticValue ?? 10}
                        onChange={(staticValue) => updateItem(idx, { staticValue }, `value:${item.id}`)}
                      />
                    )}
                    {isLineOrArea && (
                      <>
                        <NumberControl
                          label={t('designer.inspector.fields.lineWidth')}
                          value={item.lineWidth ?? 2.5}
                          min={0.5}
                          max={10}
                          step={0.5}
                          onChange={(lineWidth) => updateItem(idx, { lineWidth }, `lineWidth:${item.id}`)}
                        />
                        <SegmentedControl<ChartSeriesStrokeStyle>
                          label={t('designer.inspector.stroke.style')}
                          value={item.lineStyle || 'solid'}
                          options={[
                            { value: 'solid', label: t('designer.inspector.stroke.solid') },
                            { value: 'dashed', label: t('designer.inspector.stroke.dashed') },
                            { value: 'dotted', label: t('designer.inspector.stroke.dotted') },
                          ]}
                          onChange={(lineStyle) => updateItem(idx, { lineStyle })}
                        />
                      </>
                    )}
                  </CollapsibleContent>
                )}
              </div>
            </Collapsible>
          )
        })}
      </div>

      <Button
        type="button"
        variant="outline"
        size="xs"
        className="h-8 w-full justify-center gap-1.5 border-dashed text-2xs font-medium text-primary hover:text-primary"
        onClick={addSeries}
      >
        <Plus size={13} /> {isPie ? t('designer.inspector.series.addSlice') : t('designer.inspector.series.add')}
      </Button>
    </div>
  )
}

/** Colour swatch of a series: opens the usual colours and a hex field. */
function SeriesColorButton({
  label,
  color,
  onChange,
}: {
  label: string
  color: string
  onChange: (color: string) => void
}) {
  return (
    <Popover>
      <SimpleTooltip content={label}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={label}
            className="h-8.5 w-7 shrink-0 p-0 hover:bg-accent/60"
          >
            <span
              className="size-4.5 rounded-md border border-foreground/20 shadow-2xs"
              style={paintToCss(color, 'background')}
            />
          </Button>
        </PopoverTrigger>
      </SimpleTooltip>
      <PopoverContent className="w-60 p-3" side="left" align="start">
        <div className="mb-3 grid grid-cols-8 gap-1.5">
          {DEFAULT_SERIES_COLORS.map((swatch) => (
            <SimpleTooltip key={swatch} content={swatch}>
              <Button
                type="button"
                variant={null}
                size={null}
                aria-label={swatch}
                onClick={() => onChange(swatch)}
                className={cn(
                  'size-5 rounded-md border border-border p-0 transition-transform hover:scale-110',
                  swatch.toLowerCase() === color.toLowerCase() &&
                    'ring-2 ring-primary ring-offset-1 ring-offset-background',
                )}
                style={{ backgroundColor: swatch }}
              />
            </SimpleTooltip>
          ))}
        </div>
        <ColorControl label={label} value={color} onChange={onChange} />
      </PopoverContent>
    </Popover>
  )
}

interface SeriesTagPickerProps {
  label: string
  tagId?: string
  tag?: { id: string; name: string; dataType?: string | null; address?: string | null }
  tags: Array<{ id: string; name: string; dataType?: string | null; address?: string | null }>
  /** Picks tags in the project's tag manager popup instead of the search popover. */
  projectId?: string
  isLoading: boolean
  error: string | null
  onRetry: () => void
  onSelect: (tag: { id: string; name: string }) => void
  onUnbind: () => void
}

function SeriesTagPicker({
  label,
  tagId,
  tag,
  tags,
  projectId,
  isLoading,
  error,
  onRetry,
  onSelect,
  onUnbind,
}: SeriesTagPickerProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const [managerOpen, setManagerOpen] = useState(false)

  const tokenText = tagId ? `{${tag?.name ?? tagId}}` : '{ + }'

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next && !tagId && projectId) {
          setManagerOpen(true)
          return
        }
        setOpen(next)
        if (!next) setSearching(false)
      }}
    >
      <div className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md bg-muted/40 px-2 text-xs">
        <span className="shrink-0 text-3xs font-medium text-muted-foreground">{label}</span>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            aria-label={`${label}: ${tokenText}`}
            className={cn(
              TAG_TOKEN_CLASS_NAME,
              'h-auto min-w-0 flex-1 justify-start truncate p-0 hover:bg-transparent active:scale-100',
            )}
          >
            <span className="truncate">{tokenText}</span>
          </Button>
        </PopoverTrigger>
      </div>

      <PopoverContent className="w-72" side="left" align="start">
        {tagId && !searching ? (
          <TagTokenDetails
            tagId={tagId}
            tag={tag}
            onChangeTag={() => {
              if (projectId) {
                setOpen(false)
                setManagerOpen(true)
              } else setSearching(true)
            }}
            onUnbind={() => {
              onUnbind()
              setOpen(false)
            }}
          />
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold">{t('designer.textTemplate.chooseTag')}</p>
            <TagSearchCommand
              tags={tags}
              loading={isLoading}
              error={error}
              onRetry={onRetry}
              selectedTagId={tagId}
              onSelect={(picked) => {
                onSelect(picked)
                setOpen(false)
                setSearching(false)
              }}
            />
          </div>
        )}
      </PopoverContent>
      {projectId && (
        <TagManagerDialog
          projectId={projectId}
          open={managerOpen}
          onOpenChange={setManagerOpen}
          attachedTagIds={tagId ? [tagId] : []}
          onPickTag={(picked) => {
            onSelect(picked)
            setManagerOpen(false)
          }}
        />
      )}
    </Popover>
  )
}
