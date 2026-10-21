export type ChartSeriesStrokeStyle = 'solid' | 'dashed' | 'dotted'

export interface ChartSeriesConfig {
  id: string
  name: string
  color: string
  tagId?: string
  /** Expression (e.g. math or logic) if supported */
  expression?: string
  visible?: boolean
  // Line / Area specific
  lineWidth?: number
  lineStyle?: ChartSeriesStrokeStyle
  showPoints?: boolean
  pointSize?: number
  // Bar specific
  barWidth?: number
  // Scatter specific
  yTagId?: string // When tagId is used as X and yTagId as Y, or xTagId / yTagId
  xTagId?: string
  // Pie / Donut specific (item slice)
  staticValue?: number
}

export type ChartLegendPosition = 'top' | 'bottom' | 'left' | 'right'
export type ChartLegendAlign = 'start' | 'center' | 'end'

export type BarChartOrientation = 'vertical' | 'horizontal'
export type BarChartMode = 'grouped' | 'stacked'
export type AreaChartMode = 'standard' | 'stacked'

export interface ChartGeneralConfig {
  /** @deprecated Charts no longer render a title; kept for stored documents. */
  title?: string
  /** @deprecated Charts no longer render a header; kept for stored documents. */
  showHeader?: boolean
  /** @deprecated Charts no longer render a live status badge; kept for stored documents. */
  showStatus?: boolean
  /** @deprecated Charts no longer render a live status badge; kept for stored documents. */
  statusText?: string
  showLegend?: boolean
  /** Side of the chart the legend sits on (default: top; pie and donut: right). */
  legendPosition?: ChartLegendPosition
  /** Alignment of the legend items along their side (default: end; pie and donut: center). */
  legendAlign?: ChartLegendAlign
  /** Legend text size in px (default 11). */
  legendFontSize?: number
  /** Legend text colour (default: muted chart text). */
  legendColor?: string
  /** Show the current value next to each legend name (default: yes, scatter: no). */
  legendShowValue?: boolean
  /** Show a title above / before the legend items (default: no). */
  legendShowTitle?: boolean
  /** Text of the legend title (empty: the default "Legend" text). */
  legendTitle?: string
  showGrid?: boolean
  gridColor?: string
  textColor?: string
  fontSize?: number
  unit?: string
  min?: number
  max?: number
  autoScale?: boolean
  maxPoints?: number // Realtime buffer size
  showTimeAxis?: boolean
  timeFormat?: string
  showTooltip?: boolean
  animate?: boolean
  series?: ChartSeriesConfig[]
  // Legacy compatibility fields
  lines?: Array<{ label?: string; color?: string; name?: string }>
  color?: string
  chartType?: string
  orientation?: BarChartOrientation
  barMode?: BarChartMode
  areaMode?: AreaChartMode
  donutHoleSize?: number // e.g. 0.6 for 60% inner radius
}
