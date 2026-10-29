import { useMemo } from 'react'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'
import type { ChartSeriesConfig } from '@/features/widgets/types/chart.types'
import {
  chartLegendSettings,
  normalizeChartSeries,
  sameSeriesTags,
  syncSeriesBindings,
} from '@/features/widgets/utils/chart-series.utils'

/** Series and legend of a chart widget, and the change handler of its series editor. */
export function useChartSeriesEditor(
  widget: DesignerWidget,
  onChange: (patch: WidgetPatch) => void,
  onConfigChange: (patch: WidgetConfig, options?: { historyGroup?: string }) => void,
) {
  const config = widget.config
  const type = widget.type.toUpperCase()
  const series = useMemo(() => normalizeChartSeries(widget), [widget])
  const legend = chartLegendSettings(config, type, series.length)

  const handleSeriesChange = (newSeries: ChartSeriesConfig[], historyKey?: string) => {
    if (sameSeriesTags(newSeries, series)) {
      // Name, colour, order…: only the config changes, one undo step per edited field.
      onConfigChange(
        { series: newSeries },
        historyKey ? { historyGroup: `chart-series:${widget.id}:${historyKey}` } : undefined,
      )
      return
    }
    // A tag changed: series and bindings in one update (one undo step).
    onChange({
      config: { ...config, series: newSeries },
      bindings: syncSeriesBindings(widget.bindings ?? [], newSeries, widget.id, series),
    })
  }

  return { series, legend, handleSeriesChange }
}
