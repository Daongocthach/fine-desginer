import { useDeferredValue, useMemo, useState, type UIEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { DynamicIcon, iconNames, type IconName } from 'lucide-react/dynamic'
import { Search, Settings2, X } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { useSvgPaint } from '@/common/utils/color-paint.utils'
import { DialogBar, Dialog, DialogContent } from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/common/components/ui/popover'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { SCADA_SYMBOL_CATEGORIES, SCADA_SYMBOLS } from '@/features/widgets/constants/scada-symbols.constants'
import { type IconSet } from '@/features/widgets/utils/scada-symbols.utils'
import { cn } from '@/utils/cn'
import { selectResolvedTheme, useThemeStore } from '@/providers/theme'
import lucideCategoriesJson from '../constants/lucide-categories.json'
import type { PipeIconSelection } from './PipePickerBody'
import { IconCustomizerFields, ScadaThumbnail } from './IconPickerParts'
import { PIPE_DEFAULTS, PIPE_SHAPES, type PipeShape } from '@/features/widgets/constants/flex-pipe.constants'
import { FlexPipeView } from '@/features/widgets/components/FlexPipeView'
import { ScadaDialView } from '@/features/widgets/components/ScadaDialView'
import { DIAL_STYLES, type DialStyle } from '@/features/widgets/constants/scada-dial.constants'

export interface IconCustomizerConfig {
  color: string
  strokeWidth: number
  size: number
  absoluteStrokeWidth: boolean
}

/** What the user picked: a tintable Lucide glyph with its look, a SCADA symbol, a pipe or a dial gauge. */
export type IconPickerSelection =
  | { iconSet: 'lucide'; icon: string; config: IconCustomizerConfig }
  | { iconSet: 'scada'; symbol: string }
  | PipeIconSelection
  | DialIconSelection

/** A dial gauge face (value, range and unit are set in the inspector). */
export interface DialIconSelection {
  iconSet: 'gauge'
  style: DialStyle
}

export interface IconPickerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (selection: IconPickerSelection) => void
  /** Source shown by the picker; both share this dialog. */
  source?: IconSet
  /** Insert a new widget, or replace the symbol of the selected one. */
  mode?: 'insert' | 'replace'
  /** Icon or symbol id currently used (marked in the grid). */
  current?: string
  initialConfig?: Partial<IconCustomizerConfig>
  /** Pipe source: look of the pipe being replaced. */
  initialPipe?: Partial<PipeIconSelection['config']>
}

interface PickerItem {
  id: string
  label: string
  categories: readonly string[]
  search: string
  pipeShape?: PipeShape
  dialStyle?: DialStyle
}

interface PickerCategory {
  key: string
  label: string
  count: number
}

const PAGE_SIZE = 120

const lucideToCategories = lucideCategoriesJson as Record<string, string[]>

const LUCIDE_ITEMS: PickerItem[] = iconNames.map((name) => ({
  id: name,
  label: name,
  categories: lucideToCategories[name] ?? [],
  search: name.toLowerCase(),
}))

const LUCIDE_CATEGORIES: PickerCategory[] = (() => {
  const counts: Record<string, number> = {}
  for (const categories of Object.values(lucideToCategories)) {
    for (const category of categories) counts[category] = (counts[category] ?? 0) + 1
  }
  // Lucide category ids are technical names (e.g. food-beverage), shown title-cased.
  return Object.entries(counts)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, count]) => ({
      key,
      label: key
        .split('-')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' '),
      count,
    }))
})()

const SCADA_ITEMS: PickerItem[] = SCADA_SYMBOLS.map((symbol) => ({
  id: symbol.id,
  label: symbol.title,
  categories: [symbol.category],
  search: `${symbol.id} ${symbol.title} ${symbol.tags.join(' ')}`.toLowerCase(),
}))

/** Categories of the SCADA tab: the equipment symbols, then the pipes and gauges drawn in code. */
const SCADA_PICKER_CATEGORIES = [...SCADA_SYMBOL_CATEGORIES, 'pipes', 'meters'] as const

SCADA_ITEMS.unshift(
  ...PIPE_SHAPES.map((shape) => ({
    id: `dynamic-pipe-${shape.id}`,
    label: shape.id,
    categories: ['pipes'],
    search: `pipe water ống nước dong chay ${shape.kind} ${shape.id}`,
    pipeShape: shape.id,
  })),
)

// Dial gauge faces drawn in code (value, min–max and unit configurable), with the meters.
SCADA_ITEMS.unshift(
  ...DIAL_STYLES.map((dial) => ({
    id: `dynamic-dial-${dial.id}`,
    label: dial.id,
    categories: ['meters'],
    search: `gauge dial meter đồng hồ dong ho kim áp suất ap suat ${dial.id}`,
    dialStyle: dial.id,
  })),
)

const DEFAULT_STROKE = 2
const DEFAULT_SIZE = 32

/**
 * Picker of the Symbol group: Lucide icons or SCADA symbols in the same dialog
 * (search, categories, preview grid, selected state). Lucide icons can be
 * tinted and stroked before inserting; SCADA symbols keep their own colors.
 */
export function IconPickerDialog(props: IconPickerDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {/* A fresh body per opening and source: the customizer starts from the widget look each time. */}
      {props.open && <IconPickerBody key={props.source ?? 'lucide'} {...props} />}
    </Dialog>
  )
}

function IconPickerBody({
  onOpenChange,
  onSelect,
  source = 'lucide',
  current,
  initialConfig,
  initialPipe,
}: IconPickerDialogProps) {
  const { t } = useTranslation()
  const theme = useThemeStore(selectResolvedTheme)
  const themeColor = theme === 'dark' ? '#f8fafc' : '#0f172a'
  const scada = source === 'scada' || source === 'pipe' || source === 'gauge'

  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string | null>(
    source === 'pipe' ? 'pipes' : source === 'gauge' ? 'meters' : null,
  )
  const deferredSearch = useDeferredValue(search)
  // Infinite scroll count; a new search or category starts again from the first page.
  const filterKey = `${deferredSearch}|${selectedCategory ?? ''}`
  const [paging, setPaging] = useState({ filterKey, count: PAGE_SIZE })
  if (paging.filterKey !== filterKey) setPaging({ filterKey, count: PAGE_SIZE })
  const displayCount = paging.filterKey === filterKey ? paging.count : PAGE_SIZE

  const [color, setColor] = useState(initialConfig?.color ?? themeColor)
  const iconPaint = useSvgPaint(color, 'icon-picker')
  const [strokeWidth, setStrokeWidth] = useState(initialConfig?.strokeWidth ?? DEFAULT_STROKE)
  const [size, setSize] = useState(initialConfig?.size ?? DEFAULT_SIZE)
  const [absoluteStrokeWidth, setAbsoluteStrokeWidth] = useState(initialConfig?.absoluteStrokeWidth ?? false)

  const items = useMemo(
    () =>
      scada
        ? SCADA_ITEMS.map((item) =>
            item.pipeShape
              ? {
                  ...item,
                  label: t(`designer.palette.iconDialog.pipeShapes.${item.pipeShape}`),
                  search:
                    `${item.search} ${t(`designer.palette.iconDialog.pipeShapes.${item.pipeShape}`)}`.toLowerCase(),
                }
              : item.dialStyle
                ? {
                    ...item,
                    label: t(`designer.palette.iconDialog.dialStyles.${item.dialStyle}`),
                    search:
                      `${item.search} ${t(`designer.palette.iconDialog.dialStyles.${item.dialStyle}`)}`.toLowerCase(),
                  }
                : item,
          )
        : LUCIDE_ITEMS,
    [scada, t],
  )
  const categories = useMemo<PickerCategory[]>(
    () =>
      scada
        ? SCADA_PICKER_CATEGORIES.map((key) => ({
            key,
            label: t(`designer.palette.iconDialog.scadaCategories.${key}`),
            count: items.filter((item) => item.categories.includes(key)).length,
          })).filter((category) => category.count > 0)
        : LUCIDE_CATEGORIES,
    [items, scada, t],
  )

  const filtered = useMemo(() => {
    const query = deferredSearch.trim().toLowerCase()
    return items.filter(
      (item) =>
        (!selectedCategory || item.categories.includes(selectedCategory)) && (!query || item.search.includes(query)),
    )
  }, [deferredSearch, items, selectedCategory])
  const visible = useMemo(() => filtered.slice(0, displayCount), [filtered, displayCount])

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const target = event.currentTarget
    if (target.scrollTop + target.clientHeight >= target.scrollHeight - 200 && displayCount < filtered.length) {
      setPaging({ filterKey, count: Math.min(displayCount + PAGE_SIZE, filtered.length) })
    }
  }

  const effectiveStrokeWidth = absoluteStrokeWidth ? (strokeWidth * 24) / size : strokeWidth

  const handleSelect = (id: string) => {
    const dial = items.find((item) => item.id === id && item.dialStyle)
    if (dial?.dialStyle) {
      onSelect({ iconSet: 'gauge', style: dial.dialStyle })
      onOpenChange(false)
      return
    }
    const pipe = items.find((item) => item.id === id && item.pipeShape)
    if (pipe?.pipeShape) {
      onSelect({
        iconSet: 'pipe',
        shape: pipe.pipeShape,
        config: {
          pipeRender: initialPipe?.pipeRender ?? PIPE_DEFAULTS.render,
          flowAnimation: initialPipe?.flowAnimation ?? PIPE_DEFAULTS.animation,
          flowColor: initialPipe?.flowColor ?? PIPE_DEFAULTS.flowColor,
          pipeColor: initialPipe?.pipeColor ?? PIPE_DEFAULTS.color,
        },
      })
      onOpenChange(false)
      return
    }
    onSelect(
      scada
        ? { iconSet: 'scada', symbol: id }
        : { iconSet: 'lucide', icon: id, config: { color, strokeWidth, size, absoluteStrokeWidth } },
    )
    onOpenChange(false)
    setSearch('')
  }

  const resetCustomizer = () => {
    setColor(themeColor)
    setStrokeWidth(DEFAULT_STROKE)
    setSize(DEFAULT_SIZE)
    setAbsoluteStrokeWidth(false)
  }

  const categoryButton = (key: string | null, label: string, count: number) => {
    const active = selectedCategory === key
    return (
      <Toggle
        key={key ?? '__all'}
        size="sm"
        pressed={active}
        onPressedChange={() => setSelectedCategory(active || key === null ? null : key)}
        className={cn(
          'h-7 w-full justify-between px-2.5 text-xs font-normal',
          active
            ? 'bg-primary font-semibold text-primary-foreground hover:bg-primary hover:text-primary-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground'
            : 'text-foreground/80 hover:bg-accent',
        )}
      >
        <span className="truncate">{label}</span>
        <span
          className={cn('ml-2 font-mono text-2xs', active ? 'text-primary-foreground/90' : 'text-muted-foreground')}
        >
          {count}
        </span>
      </Toggle>
    )
  }

  return (
    <DialogContent
      showCloseButton={false}
      aria-describedby={undefined}
      className="flex h-[88vh] max-h-[820px] w-[min(1140px,calc(100vw-32px))] max-w-none flex-col gap-0 overflow-hidden p-0 sm:rounded-xl"
    >
      <DialogBar
        title={scada ? t('designer.palette.iconDialog.scadaTitle') : t('designer.palette.iconDialog.title')}
        onClose={() => onOpenChange(false)}
      />

      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-4">
        <div className="relative min-w-0 flex-1">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('designer.palette.iconDialog.searchPlaceholder')}
            aria-label={t('designer.palette.iconDialog.searchPlaceholder')}
            startIcon={<Search size={15} className="text-muted-foreground" />}
            autoFocus
            className="h-8 bg-background pr-9 pl-9 text-xs shadow-2xs sm:text-sm"
          />
          {search && (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => setSearch('')}
              className="absolute top-1/2 right-2.5 h-6 w-6 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label={t('common.clear')}
            >
              <X size={13} />
            </Button>
          )}
        </div>
        {!scada && (
          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" size="icon-sm" aria-label={t('nav.settings')}>
                <Settings2 size={16} />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-3">
              <IconCustomizerFields
                color={color}
                onColorChange={setColor}
                strokeWidth={strokeWidth}
                onStrokeWidthChange={setStrokeWidth}
                size={size}
                onSizeChange={setSize}
                absoluteStrokeWidth={absoluteStrokeWidth}
                onAbsoluteStrokeWidthChange={setAbsoluteStrokeWidth}
                onReset={resetCustomizer}
              />
            </PopoverContent>
          </Popover>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        <aside className="w-full shrink-0 space-y-4 overflow-y-auto border-b border-border/80 bg-muted/30 p-4 md:w-72 md:border-r md:border-b-0">
          <nav aria-label={t('designer.palette.iconDialog.categories')} className="space-y-1.5">
            <div className="px-1 py-0.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {t('designer.palette.iconDialog.categories')}
            </div>
            <div className="space-y-0.5">
              {categoryButton(null, t('designer.palette.iconDialog.allCategories'), items.length)}
              {categories.map((category) => categoryButton(category.key, category.label, category.count))}
            </div>
          </nav>
        </aside>

        <main className="flex min-h-0 flex-1 flex-col space-y-3.5 p-5">
          <p role="status" className="px-1 font-mono text-2xs text-muted-foreground">
            {t('designer.palette.iconDialog.countInfo', { shown: visible.length, total: filtered.length })}
          </p>

          <div className="min-h-0 flex-1 overflow-y-auto pr-1" onScroll={handleScroll}>
            {iconPaint.defs && (
              <svg aria-hidden="true" width={0} height={0} className="pointer-events-none absolute">
                <defs>{iconPaint.defs}</defs>
              </svg>
            )}
            {visible.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-12 text-center text-xs text-muted-foreground">
                <p>{t('designer.palette.iconDialog.noResults')}</p>
                {(search || selectedCategory) && (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={() => {
                      setSearch('')
                      setSelectedCategory(null)
                    }}
                    className="mt-2 h-auto p-0 text-2xs"
                  >
                    {t('designer.sidebar.clearFilter')}
                  </Button>
                )}
              </div>
            ) : (
              <div
                className={cn(
                  'grid gap-2 p-1',
                  scada
                    ? 'grid-cols-[repeat(auto-fill,minmax(112px,1fr))]'
                    : 'grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10',
                )}
              >
                {visible.map((item) => {
                  const selected =
                    item.id === current ||
                    (source === 'pipe' && item.pipeShape === current) ||
                    (source === 'gauge' && item.dialStyle === current)
                  return (
                    <SimpleTooltip key={item.id} content={item.label}>
                      <Toggle
                        aria-label={item.label}
                        pressed={selected}
                        onPressedChange={() => handleSelect(item.id)}
                        className={cn(
                          'group h-auto flex-col gap-1 border border-input/60 bg-background/80 p-1.5 transition-all',
                          'hover:border-primary/60 hover:bg-primary/5 hover:shadow-xs active:scale-95',
                          'data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-foreground data-[state=on]:ring-1 data-[state=on]:ring-primary',
                          scada ? 'w-full' : 'size-12',
                        )}
                      >
                        {scada ? (
                          <>
                            {item.dialStyle ? (
                              <span className="flex h-20 w-full items-center justify-center rounded-lg bg-hmi-surface p-1">
                                <ScadaDialView
                                  config={{
                                    iconSet: 'gauge',
                                    gaugeStyle: item.dialStyle,
                                    value: 6.2,
                                    min: 0,
                                    max: 10,
                                    unit: 'bar',
                                  }}
                                  alt=""
                                />
                              </span>
                            ) : item.pipeShape ? (
                              <span className="flex h-20 w-full items-center justify-center rounded-lg bg-hmi-surface p-2">
                                <FlexPipeView
                                  config={{
                                    pipeShape: item.pipeShape,
                                    pipeRender: '3d',
                                    pipeDiameter: 12,
                                  }}
                                  width={96}
                                  height={64}
                                  alt=""
                                />
                              </span>
                            ) : (
                              <ScadaThumbnail id={item.id} />
                            )}
                            <span className="w-full truncate text-center text-3xs font-normal text-muted-foreground">
                              {item.label}
                            </span>
                          </>
                        ) : (
                          <span
                            className="flex items-center justify-center"
                            style={iconPaint.defs ? undefined : { color }}
                          >
                            <DynamicIcon
                              name={item.id as IconName}
                              color={iconPaint.defs ? iconPaint.paint : undefined}
                              size={Math.min(32, Math.max(18, size))}
                              strokeWidth={effectiveStrokeWidth}
                            />
                          </span>
                        )}
                      </Toggle>
                    </SimpleTooltip>
                  )
                })}
              </div>
            )}
          </div>
        </main>
      </div>
    </DialogContent>
  )
}
