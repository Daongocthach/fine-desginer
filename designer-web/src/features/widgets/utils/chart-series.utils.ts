import type { TFunction } from 'i18next'
import type { DesignerWidget, WidgetBinding, WidgetConfig } from '../types'
import type { ChartLegendAlign, ChartLegendPosition, ChartSeriesConfig } from '../types/chart.types'

export const DEFAULT_SERIES_COLORS = [
  '#2563eb', // blue
  '#16a34a', // green
  '#f59e0b', // amber
  '#dc2626', // red
  '#8b5cf6', // purple
  '#06b6d4', // cyan
  '#ec4899', // pink
  '#14b8a6', // teal
]

/**
 * Normalizes chart series configuration from a widget.
 * Seamlessly backwards compatible with:
 * - config.series (new standard array of ChartSeriesConfig)
 * - config.lines (legacy lines: Array<{ label?: string, color?: string }>)
 * - config.color (legacy single color)
 * - widget.bindings (bound tags for 'value', 'series', 'value2', 'series_N')
 */
export function normalizeChartSeries(widget: DesignerWidget): ChartSeriesConfig[] {
  const config = widget.config || {}
  const bindings = widget.bindings || []

  // If new series array already exists in config, reconcile with bindings
  if (Array.isArray(config.series)) {
    return (config.series as Partial<ChartSeriesConfig>[]).map((s, idx) => {
      const id = s.id || `series_${idx + 1}`
      // Check if there is an explicit series binding (either property === id or series property)
      const boundTag = bindings.find((b) => b.property === id)?.tagId || s.tagId
      const yBoundTag = bindings.find((b) => b.property === `${id}_y`)?.tagId || s.yTagId
      const xBoundTag = bindings.find((b) => b.property === `${id}_x`)?.tagId || s.xTagId

      return {
        id,
        // Kept as typed (even empty): the default name is only shown, see `seriesLabel`.
        name: typeof s.name === 'string' ? s.name : '',
        color: s.color || DEFAULT_SERIES_COLORS[idx % DEFAULT_SERIES_COLORS.length],
        tagId: boundTag,
        expression: s.expression,
        visible: s.visible !== false,
        lineWidth: typeof s.lineWidth === 'number' ? s.lineWidth : undefined,
        lineStyle: s.lineStyle || 'solid',
        showPoints: s.showPoints,
        pointSize: s.pointSize,
        barWidth: s.barWidth,
        yTagId: yBoundTag,
        xTagId: xBoundTag,
        staticValue: typeof s.staticValue === 'number' ? s.staticValue : undefined,
      }
    })
  }

  // Legacy case 1: config.lines array exists
  if (Array.isArray(config.lines) && config.lines.length > 0) {
    return (config.lines as Array<{ label?: string; color?: string; name?: string }>).map((line, idx) => {
      const id = `series_${idx + 1}`
      // Bindings for line 0 could be 'value' or 'series', line 1 could be 'value2'
      const legacyProp = idx === 0 ? 'value' : idx === 1 ? 'value2' : `series_${idx + 1}`
      const boundTag = bindings.find((b) => b.property === legacyProp || b.property === id)?.tagId

      return {
        id,
        name: line.name || line.label || '',
        color: line.color || DEFAULT_SERIES_COLORS[idx % DEFAULT_SERIES_COLORS.length],
        tagId: boundTag,
        visible: true,
        lineStyle: 'solid',
      }
    })
  }

  // Legacy case 2: single series with config.color or binding on 'value' / 'series'
  const boundVal1 = bindings.find((b) => b.property === 'value' || b.property === 'series')?.tagId
  const boundVal2 = bindings.find((b) => b.property === 'value2')?.tagId

  const series1: ChartSeriesConfig = {
    id: 'series_1',
    name: typeof config.title === 'string' && config.title ? config.title : '',
    color: typeof config.color === 'string' ? config.color : DEFAULT_SERIES_COLORS[0],
    tagId: boundVal1,
    visible: true,
    lineStyle: 'solid',
  }

  if (boundVal2) {
    const series2: ChartSeriesConfig = {
      id: 'series_2',
      name: '',
      color: DEFAULT_SERIES_COLORS[1],
      tagId: boundVal2,
      visible: true,
      lineStyle: 'solid',
    }
    return [series1, series2]
  }

  return [series1]
}

/**
 * Synchronizes series tags into widget.bindings so that tag subscription
 * and resolution engine track all series tags automatically.
 */
export function syncSeriesBindings(
  currentBindings: WidgetBinding[] = [],
  seriesList: ChartSeriesConfig[],
  widgetId: string,
  previousSeries: ChartSeriesConfig[] = [],
): WidgetBinding[] {
  // Retain non-series bindings (such as 'visible', 'title', etc.)
  const reservedSeriesProps = new Set<string>()
  ;[...previousSeries, ...seriesList].forEach((s) => {
    reservedSeriesProps.add(s.id)
    reservedSeriesProps.add(`${s.id}_x`)
    reservedSeriesProps.add(`${s.id}_y`)
  })
  // Legacy series properties that might have been used
  reservedSeriesProps.add('value')
  reservedSeriesProps.add('value2')
  reservedSeriesProps.add('series')

  const otherBindings = currentBindings.filter((b) => !b.property || !reservedSeriesProps.has(b.property))

  const newSeriesBindings: WidgetBinding[] = []

  seriesList.forEach((s, idx) => {
    if (s.tagId) {
      const existing = currentBindings.find((b) => b.property === s.id || (idx === 0 && b.property === 'value'))
      newSeriesBindings.push({
        ...(existing ?? {}),
        id: existing?.id,
        widgetId,
        property: s.id,
        tagId: s.tagId,
        bindingType: 'READ',
        transform: existing?.transform ?? existing?.config ?? {},
      })
      // If it's series 1, also mirror to 'value' for backwards compatibility
      if (idx === 0) {
        newSeriesBindings.push({
          ...(existing ?? {}),
          id: existing?.id ? `${existing.id}_legacy_val` : undefined,
          widgetId,
          property: 'value',
          tagId: s.tagId,
          bindingType: 'READ',
          transform: existing?.transform ?? existing?.config ?? {},
        })
      }
    }

    // For scatter X tag
    if (s.xTagId) {
      const propX = `${s.id}_x`
      const existingX = currentBindings.find((b) => b.property === propX)
      newSeriesBindings.push({
        ...(existingX ?? {}),
        widgetId,
        property: propX,
        tagId: s.xTagId,
        bindingType: 'READ',
        transform: existingX?.transform ?? {},
      })
    }

    // For scatter Y tag
    if (s.yTagId) {
      const propY = `${s.id}_y`
      const existingY = currentBindings.find((b) => b.property === propY)
      newSeriesBindings.push({
        ...(existingY ?? {}),
        widgetId,
        property: propY,
        tagId: s.yTagId,
        bindingType: 'READ',
        transform: existingY?.transform ?? {},
      })
    }
  })

  return [...otherBindings, ...newSeriesBindings]
}

/** Pie and donut charts call their series "slices". */
export function isPieChartType(type: string): boolean {
  const upper = type.toUpperCase()
  return upper === 'PIE_CHART' || upper === 'DONUT_CHART'
}

/** Name shown for a series: what the user typed, or "Series N" / "Slice N" when it is empty. */
export function seriesLabel(
  series: Pick<ChartSeriesConfig, 'name'>,
  index: number,
  t: TFunction,
  kind: 'series' | 'slice' = 'series',
): string {
  const typed = typeof series.name === 'string' ? series.name.trim() : ''
  if (typed) return typed
  return t(kind === 'slice' ? 'widgets.chart.sliceN' : 'widgets.chart.seriesN', { n: index + 1 })
}

export interface ChartLegendSettings {
  visible: boolean
  position: ChartLegendPosition
  align: ChartLegendAlign
  fontSize: number
  color?: string
  showValue: boolean
  /** Show the legend title. */
  showTitle: boolean
  /** Typed title text (trimmed; empty means the default "Legend" text). */
  title: string
}

const LEGEND_POSITIONS: readonly ChartLegendPosition[] = ['top', 'bottom', 'left', 'right']
const LEGEND_ALIGNS: readonly ChartLegendAlign[] = ['start', 'center', 'end']

/**
 * Legend settings of a chart. Without `showLegend`, pie charts show it and the
 * other charts only show it from two series on (as before); the switch, once
 * set, always wins, so one series can have a legend too.
 */
export function chartLegendSettings(config: WidgetConfig, type: string, seriesCount: number): ChartLegendSettings {
  const pie = isPieChartType(type)
  const visible = typeof config.showLegend === 'boolean' ? config.showLegend : pie || seriesCount > 1
  const position = LEGEND_POSITIONS.includes(config.legendPosition as ChartLegendPosition)
    ? (config.legendPosition as ChartLegendPosition)
    : pie
      ? 'right'
      : 'top'
  const align = LEGEND_ALIGNS.includes(config.legendAlign as ChartLegendAlign)
    ? (config.legendAlign as ChartLegendAlign)
    : pie
      ? 'center'
      : 'end'
  const fontSize =
    typeof config.legendFontSize === 'number' && Number.isFinite(config.legendFontSize)
      ? Math.min(48, Math.max(8, config.legendFontSize))
      : 11
  const color = typeof config.legendColor === 'string' && config.legendColor ? config.legendColor : undefined
  const showValue =
    typeof config.legendShowValue === 'boolean' ? config.legendShowValue : type.toUpperCase() !== 'SCATTER_CHART'
  const showTitle = config.legendShowTitle === true
  const title = typeof config.legendTitle === 'string' ? config.legendTitle.trim() : ''
  return { visible, position, align, fontSize, color, showValue, showTitle, title }
}

/** Whether two series lists read the same tags (only then do the widget bindings need an update). */
export function sameSeriesTags(a: ChartSeriesConfig[], b: ChartSeriesConfig[]): boolean {
  if (a.length !== b.length) return false
  return a.every((item, idx) => {
    const other = b[idx]
    return (
      item.id === other.id && item.tagId === other.tagId && item.xTagId === other.xTagId && item.yTagId === other.yTagId
    )
  })
}

/** Series of the widget with one renamed (written to `config.series`, also for legacy charts). */
export function withSeriesName(widget: DesignerWidget, seriesId: string, name: string): ChartSeriesConfig[] {
  return normalizeChartSeries(widget).map((item) => (item.id === seriesId ? { ...item, name } : item))
}

/** Window event: select a series of a chart in the inspector (detail: `{ widgetId, seriesId }`). */
export const FOCUS_CHART_SERIES_EVENT = 'fine-designer:focus-chart-series'

export interface FocusChartSeriesDetail {
  widgetId: string
  seriesId: string
}
