import type { normalizeChartSeries } from '../utils/chart-series.utils'
import type { TrendPoint as SeriesPoint } from '../utils/trend-history.utils'

type ChartSeries = ReturnType<typeof normalizeChartSeries>[number]

export interface SeriesPathPoint {
  x: number
  y: number
  val: number
  baseY: number
  index: number
}

export interface SeriesPath {
  series: ChartSeries
  lineWidth: number
  segments: SeriesPathPoint[][]
  polyline: string[]
  areaPaths: string[]
}

interface SeriesPathsInput {
  activeSeries: ChartSeries[]
  renderedPoints: SeriesPoint[]
  getX: (idx: number, total: number) => number
  defaultLineWidth: number
  isArea: boolean
  isStackedArea: boolean
  min: number
  max: number
  range: number
  plotTop: number
  plotBottom: number
}

/** Polylines (and area polygons) of every active series in viewBox units. */
export function buildSeriesPaths({
  activeSeries,
  renderedPoints,
  getX,
  defaultLineWidth,
  isArea,
  isStackedArea,
  min,
  max,
  range,
  plotTop,
  plotBottom,
}: SeriesPathsInput): SeriesPath[] {
  if (renderedPoints.length === 0) return []

  const getY = (val: number) => {
    const clamped = Math.min(max, Math.max(min, val))
    return plotBottom - ((clamped - min) / range) * (plotBottom - plotTop)
  }

  // For stacked area, compute baseline accumulation
  const baselines = renderedPoints.map(() => ({ positive: 0, negative: 0 }))

  return activeSeries.map((s) => {
    const lineWidth = s.lineWidth ?? defaultLineWidth
    const segments: Array<Array<{ x: number; y: number; val: number; baseY: number; index: number }>> = []
    let currentSegment: Array<{ x: number; y: number; val: number; baseY: number; index: number }> = []

    renderedPoints.forEach((p, pIdx) => {
      const rawVal = p.values[s.id]
      if (rawVal === undefined || !Number.isFinite(rawVal)) {
        if (currentSegment.length > 0) {
          segments.push(currentSegment)
          currentSegment = []
        }
      } else {
        const x = getX(pIdx, renderedPoints.length)
        let val = rawVal
        let base = 0
        if (isStackedArea) {
          const side = rawVal >= 0 ? 'positive' : 'negative'
          base = baselines[pIdx][side]
          val = base + rawVal
          baselines[pIdx][side] = val
        }
        const y = getY(val)
        currentSegment.push({ x, y, val, baseY: getY(base), index: pIdx })
      }
    })
    if (currentSegment.length > 0) {
      segments.push(currentSegment)
    }

    const polyline = segments
      .map((seg) => seg.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' '))
      .filter(Boolean)

    // Generate area polygon if area chart
    let areaPaths: string[] = []
    if (isArea) {
      areaPaths = segments.map((seg) => {
        if (seg.length === 0) return ''
        const topCoords = seg.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' L ')
        const bottomCoords = [...seg]
          .reverse()
          .map((pt) => `${pt.x.toFixed(1)},${pt.baseY.toFixed(1)}`)
          .join(' L ')
        return `M ${topCoords} L ${bottomCoords} Z`
      })
    }

    return {
      series: s,
      lineWidth,
      segments,
      polyline,
      areaPaths,
    }
  })
}
