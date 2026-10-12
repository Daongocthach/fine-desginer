import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useStableCallback } from '@/hooks/useStableCallback'
import type { DesignerWidget } from '@/features/widgets/types'
import type { ChartSeriesConfig } from '@/features/widgets/types/chart.types'
import { isPieChartType, normalizeChartSeries, seriesLabel } from '@/features/widgets/utils/chart-series.utils'

interface ChartLegendInlineEditorProps {
  widget: DesignerWidget
  seriesId: string
  zoom: number
  /** New series list after typing (only called when the name changed). */
  onCommit: (series: ChartSeriesConfig[]) => void
  /** Tab / Shift+Tab: go on to the next / previous legend item. */
  onMove: (seriesId: string) => void
  onClose: () => void
}

/** Screen box and font of the legend item, read once when the editor opens. */
function measureItem(widgetId: string, seriesId: string, zoom: number): CSSProperties | null {
  const item = document.querySelector<HTMLElement>(
    `[data-widget-id="${CSS.escape(widgetId)}"] [data-chart-legend-item="${CSS.escape(seriesId)}"]`,
  )
  if (!item) return null
  const rect = item.getBoundingClientRect()
  const fontSize = Number.parseFloat(window.getComputedStyle(item).fontSize)
  return {
    left: rect.left - 2,
    top: rect.top - 2,
    minWidth: Math.max(rect.width + 4, 120),
    height: Math.max(rect.height + 4, 24),
    fontSize: Number.isFinite(fontSize) ? Math.max(12, fontSize * zoom) : 12,
  }
}

/**
 * Renames a chart series right on its legend item (double-click). Enter or
 * leaving the field commits, Escape cancels, Tab / Shift+Tab commit and go to
 * the next / previous item. Mount it with a `key` per series.
 */
export function ChartLegendInlineEditor({
  widget,
  seriesId,
  zoom,
  onCommit,
  onMove,
  onClose,
}: ChartLegendInlineEditorProps) {
  const { t } = useTranslation()
  const [series] = useState(() => normalizeChartSeries(widget))
  const index = series.findIndex((item) => item.id === seriesId)
  const kind = isPieChartType(widget.type) ? 'slice' : 'series'
  const [initial] = useState(() => (index >= 0 ? series[index].name : ''))
  const [value, setValue] = useState(initial)
  const [box] = useState(() => measureItem(widget.id, seriesId, zoom))
  const doneRef = useRef(false)

  const finish = useStableCallback((commit: boolean, step?: 1 | -1) => {
    if (doneRef.current) return
    doneRef.current = true
    if (commit && index >= 0 && value !== initial) {
      onCommit(series.map((item) => (item.id === seriesId ? { ...item, name: value } : item)))
    }
    if (step && series.length > 1) onMove(series[(index + step + series.length) % series.length].id)
    else onClose()
  })

  useEffect(() => {
    // The legend item is gone (legend hidden, series removed): nothing to edit.
    if (!box || index < 0) finish(false)
  }, [box, index, finish])

  // Scrolling or zooming the canvas moves the item away from the field: commit and close.
  useEffect(() => {
    const close = () => finish(true)
    window.addEventListener('wheel', close, { passive: true })
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('wheel', close)
      window.removeEventListener('resize', close)
    }
  }, [finish])

  if (!box || index < 0) return null
  const placeholder = seriesLabel({ name: '' }, index, t, kind)
  return createPortal(
    <input
      // Opened by a double-click on the legend: typing starts right away.
      autoFocus
      value={value}
      placeholder={placeholder}
      aria-label={t('designer.inspector.legend.rename', { name: seriesLabel(series[index], index, t, kind) })}
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(true)}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        // Keep Delete, arrows, ⌘Z… inside the field instead of the canvas shortcuts.
        event.stopPropagation()
        if (event.key === 'Escape') {
          event.preventDefault()
          finish(false)
        } else if (event.key === 'Enter') {
          event.preventDefault()
          finish(true)
        } else if (event.key === 'Tab') {
          event.preventDefault()
          finish(true, event.shiftKey ? -1 : 1)
        }
      }}
      style={{ position: 'fixed', ...box }}
      className="z-[90] rounded-md border-2 border-primary bg-background px-1.5 font-medium text-foreground shadow-lg outline-none placeholder:text-muted-foreground/70"
    />,
    document.body,
  )
}
