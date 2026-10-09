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

export type BarChartOrientation = 'vertical' | 'horizontal'
export type BarChartMode = 'grouped' | 'stacked'
export type AreaChartMode = 'standard' | 'stacked'

export interface ChartGeneralConfig {
  /** @deprecated Charts no longer render a title; kept for stored documents. */
  title?: string
  /** @deprecated Charts no longer render a header; kept for stored documents. */
  showHeader?: boolean
  /** Live status dot overlay (default true). */
  showStatus?: boolean
  /** Text next to the status dot (default "LIVE"; empty shows only the dot). */
  statusText?: string
  showLegend?: boolean
  legendPosition?: 'top' | 'bottom' | 'left' | 'right'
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
