import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Trash2, ChevronDown, ChevronRight, AlertCircle } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { useProjectTags } from '@/features/tags/hooks'
import { tagBelongsToProject } from '@/features/widgets/utils/binding-values.utils'
import type { ChartSeriesConfig, ChartSeriesStrokeStyle } from '@/features/widgets/types/chart.types'
import { DEFAULT_SERIES_COLORS } from '@/features/widgets/utils/chart-series.utils'
import { TagSearchCommand } from '../text-template/TagSearchCommand'
import { TagTokenDetails } from './TagTokenDetails'
import { TAG_TOKEN_CLASS_NAME } from '../../constants/inspector.constants'
import { ColorControl, NumberControl, SegmentedControl } from './InspectorControls'
import { cn } from '@/utils/cn'

interface ChartSeriesListEditorProps {
  series: ChartSeriesConfig[]
  onChange: (series: ChartSeriesConfig[]) => void
  projectId?: string
  chartType: string
}

export function ChartSeriesListEditor({ series, onChange, projectId, chartType }: ChartSeriesListEditorProps) {
  const { t } = useTranslation()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const query = useProjectTags(projectId)
  const tags = useMemo(
    () => (query.data ?? []).filter((tag) => tagBelongsToProject(tag, projectId)),
    [projectId, query.data],
  )

  const isScatter = chartType === 'SCATTER_CHART'
  const isLineOrArea = chartType === 'REALTIME_TREND' || chartType === 'AREA_CHART' || chartType === 'line'
  const isPieOrDonut = chartType === 'PIE_CHART' || chartType === 'DONUT_CHART'

  const updateItem = (index: number, patch: Partial<ChartSeriesConfig>) => {
    const updated = series.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    onChange(updated)
  }

  const moveItem = (index: number, delta: number) => {
    const target = index + delta
    if (target < 0 || target >= series.length) return
    const next = [...series]
    ;[next[index], next[target]] = [next[target], next[index]]
    onChange(next)
  }

  const removeItem = (index: number) => {
    onChange(series.filter((_, idx) => idx !== index))
  }

  const addSeries = () => {
    const newIdx = series.length + 1
    const newColor = DEFAULT_SERIES_COLORS[series.length % DEFAULT_SERIES_COLORS.length]
    const newSeries: ChartSeriesConfig = {
      id: `series_${Date.now()}_${newIdx}`,
      name: `${t('designer.inspector.groups.series', 'Chuỗi')} ${newIdx}`,
      color: newColor,
      visible: true,
      lineStyle: 'solid',
      lineWidth: 2.5,
    }
    onChange([...series, newSeries])
    setExpandedId(newSeries.id)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col divide-y divide-border/40 rounded-lg border border-border/60 bg-field/30">
        {series.map((item, idx) => {
          const isExpanded = expandedId === item.id
          const tag = tags.find((t) => t.id === item.tagId)
          const isMissingTag = Boolean(item.tagId && !tag && !query.isLoading)

          return (
            <div key={item.id} className="flex flex-col p-2 text-xs">
              {/* Row header: Expand button, color dot, name input, visibility, reorder, delete */}
              <div className="flex items-center gap-1.5 min-w-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="h-6 w-6 shrink-0 text-muted-foreground"
                  onClick={() => setExpandedId(isExpanded ? null : item.id)}
                >
                  {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                </Button>

                <div
                  className="h-3 w-3 shrink-0 rounded-full border border-black/10 dark:border-white/10"
                  style={{ backgroundColor: item.color }}
                />

                <Input
                  enableSymbols
                  value={item.name}
                  onChange={(e) => updateItem(idx, { name: e.target.value })}
                  placeholder={t('designer.inspector.fields.name', 'Tên chuỗi')}
                  className="h-7 min-w-0 flex-1 px-2 text-xs"
                />

                {isMissingTag && (
                  <span
                    className="text-amber-500 shrink-0"
                    title={t('designer.binding.tagNotFound', 'Không tìm thấy tag')}
                  >
                    <AlertCircle size={13} />
                  </span>
                )}

                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className={cn(
                    'h-6 w-6 shrink-0',
                    item.visible === false ? 'text-muted-foreground/40' : 'text-muted-foreground',
                  )}
                  onClick={() => updateItem(idx, { visible: item.visible === false })}
                  title={item.visible === false ? t('common.show') : t('common.hide')}
                >
                  {item.visible === false ? <EyeOff size={13} /> : <Eye size={13} />}
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="h-6 w-6 shrink-0"
                  disabled={idx === 0}
                  onClick={() => moveItem(idx, -1)}
                  title={t('designer.inspector.options.moveUp')}
                >
                  <ArrowUp size={12} />
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="h-6 w-6 shrink-0"
                  disabled={idx === series.length - 1}
                  onClick={() => moveItem(idx, 1)}
                  title={t('designer.inspector.options.moveDown')}
                >
                  <ArrowDown size={12} />
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="h-6 w-6 shrink-0 text-muted-foreground hover:text-destructive"
                  onClick={() => removeItem(idx)}
                  title={t('common.delete')}
                >
                  <Trash2 size={12} />
                </Button>
              </div>

              {/* Tag Binding Token Row (always visible or quick pick) */}
              <div className="mt-1.5 flex items-center gap-2 pl-7">
                <span className="w-12 shrink-0 text-[11px] text-muted-foreground">
                  {isScatter ? 'Y-Tag' : t('designer.inspector.fields.tag', 'Tag')}
                </span>
                <SeriesTagPicker
                  tagId={item.tagId}
                  tag={tag}
                  tags={tags}
                  isLoading={query.isLoading}
                  error={query.error ? t('designer.textTemplate.loadTagsError') : null}
                  onRetry={() => void query.refetch()}
                  onSelect={(picked) => updateItem(idx, { tagId: picked.id })}
                  onUnbind={() => updateItem(idx, { tagId: undefined })}
                />
              </div>

              {isScatter && (
                <div className="mt-1 flex items-center gap-2 pl-7">
                  <span className="w-12 shrink-0 text-[11px] text-muted-foreground">X-Tag</span>
                  <SeriesTagPicker
                    tagId={item.xTagId}
                    tag={tags.find((t) => t.id === item.xTagId)}
                    tags={tags}
                    isLoading={query.isLoading}
                    error={query.error ? t('designer.textTemplate.loadTagsError') : null}
                    onRetry={() => void query.refetch()}
                    onSelect={(picked) => updateItem(idx, { xTagId: picked.id })}
                    onUnbind={() => updateItem(idx, { xTagId: undefined })}
                  />
                </div>
              )}

              {/* Expanded details */}
              {isExpanded && (
                <div className="mt-2 space-y-2 border-t border-border/40 pt-2 pl-7">
                  <ColorControl
                    label={t('designer.properties.color', 'Màu sắc')}
                    value={item.color}
                    onChange={(color) => updateItem(idx, { color })}
                  />

                  {isPieOrDonut && !item.tagId && (
                    <NumberControl
                      label={t('designer.properties.value', 'Giá trị tĩnh')}
                      value={item.staticValue ?? 10}
                      onChange={(staticValue) => updateItem(idx, { staticValue })}
                    />
                  )}

                  {isLineOrArea && (
                    <>
                      <NumberControl
                        label={t('designer.inspector.fields.lineWidth', 'Độ dày nét')}
                        value={item.lineWidth ?? 2.5}
                        min={0.5}
                        max={10}
                        step={0.5}
                        onChange={(lineWidth) => updateItem(idx, { lineWidth })}
                      />
                      <SegmentedControl<ChartSeriesStrokeStyle>
                        label={t('designer.inspector.stroke.style', 'Kiểu nét')}
                        value={item.lineStyle || 'solid'}
                        options={[
                          { value: 'solid', label: t('designer.inspector.stroke.solid', 'Liền') },
                          { value: 'dashed', label: t('designer.inspector.stroke.dashed', 'Nét đứt') },
                          { value: 'dotted', label: t('designer.inspector.stroke.dotted', 'Chấm') },
                        ]}
                        onChange={(lineStyle) => updateItem(idx, { lineStyle })}
                      />
                    </>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <Button
        type="button"
        variant="ghost"
        size="xs"
        className="h-7 w-full justify-center gap-1 text-[11px] text-primary hover:text-primary"
        onClick={addSeries}
      >
        <Plus size={13} /> {t('designer.inspector.series.add', 'Thêm chuỗi dữ liệu')}
      </Button>
    </div>
  )
}

interface SeriesTagPickerProps {
  tagId?: string
  tag?: { id: string; name: string; dataType?: string | null; address?: string | null }
  tags: Array<{ id: string; name: string; dataType?: string | null; address?: string | null }>
  isLoading: boolean
  error: string | null
  onRetry: () => void
  onSelect: (tag: { id: string; name: string }) => void
  onUnbind: () => void
}

function SeriesTagPicker({ tagId, tag, tags, isLoading, error, onRetry, onSelect, onUnbind }: SeriesTagPickerProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)

  const tokenText = tagId ? `{${tag?.name ?? tagId}}` : '{ + }'

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setSearching(false)
      }}
    >
      <div className="flex h-7 min-w-0 flex-1 items-center gap-1 rounded-md border border-input/60 bg-field/40 px-2 text-xs">
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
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
            onChangeTag={() => setSearching(true)}
            onUnbind={() => {
              onUnbind()
              setOpen(false)
            }}
          />
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-[13px] font-semibold">{t('designer.textTemplate.chooseTag')}</p>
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
    </Popover>
  )
}
