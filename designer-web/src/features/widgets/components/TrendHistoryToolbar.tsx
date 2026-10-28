import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarRange, ChevronLeft, ChevronRight, Download, Radio, ZoomOut } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import { TREND_RANGE_PRESETS, datetimeLocalValue, type TrendWindow } from '../utils/trend-history.utils'

export type TrendPresetKey = (typeof TREND_RANGE_PRESETS)[number]['key']

interface TrendHistoryToolbarProps {
  /** Browsed range; null while the chart follows live values. */
  window: TrendWindow | null
  preset: TrendPresetKey | null
  loading: boolean
  exporting: boolean
  message?: string
  onLive: () => void
  onPreset: (key: TrendPresetKey) => void
  onShift: (direction: -1 | 1) => void
  onZoomOut: () => void
  onRange: (window: TrendWindow) => void
  onExport: () => void
}

const buttonClass =
  'h-[1.9em] min-w-[1.9em] gap-[0.3em] rounded-sm px-[0.45em] text-[1em] font-medium text-hmi-text-secondary hover:bg-hmi-surface-muted hover:text-hmi-text active:scale-100'
const activeClass = 'bg-hmi-surface-muted text-hmi-text'

/** Live / range buttons of a trend that can browse its stored history. */
export function TrendHistoryToolbar({
  window,
  preset,
  loading,
  exporting,
  message,
  onLive,
  onPreset,
  onShift,
  onZoomOut,
  onRange,
  onExport,
}: TrendHistoryToolbarProps) {
  const { t } = useTranslation()
  const [custom, setCustom] = useState<{ from: string; to: string } | null>(null)
  const customFrom = custom ? new Date(custom.from).getTime() : NaN
  const customTo = custom ? new Date(custom.to).getTime() : NaN
  const customValid = Number.isFinite(customFrom) && Number.isFinite(customTo) && customFrom < customTo

  const openCustom = () => {
    if (custom) return setCustom(null)
    const now = Date.now()
    const range = window ?? { from: now - 3_600_000, to: now }
    setCustom({ from: datetimeLocalValue(range.from), to: datetimeLocalValue(range.to) })
  }

  const icon = 'size-[1.1em] shrink-0'
  return (
    <div className="relative mb-[0.3em] text-3xs" data-trend-history-toolbar>
      <div className="flex flex-wrap items-center gap-[0.2em]">
        <Button
          type="button"
          variant="ghost"
          aria-pressed={!window}
          className={cn(buttonClass, !window && 'text-hmi-ok')}
          onClick={onLive}
        >
          <Radio className={icon} aria-hidden="true" />
          {t('widgets.trendHistory.live')}
        </Button>
        {TREND_RANGE_PRESETS.map(({ key }) => (
          <Button
            key={key}
            type="button"
            variant="ghost"
            aria-pressed={preset === key}
            title={t(`widgets.trendHistory.presetTitle.${key}`)}
            className={cn(buttonClass, preset === key && activeClass)}
            onClick={() => onPreset(key)}
          >
            {t(`widgets.trendHistory.preset.${key}`)}
          </Button>
        ))}
        <span className="mx-[0.2em] h-[1.2em] w-px bg-hmi-border-subtle" aria-hidden="true" />
        <Button
          type="button"
          variant="ghost"
          className={buttonClass}
          aria-label={t('widgets.trendHistory.earlier')}
          title={t('widgets.trendHistory.earlier')}
          onClick={() => onShift(-1)}
        >
          <ChevronLeft className={icon} aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={buttonClass}
          aria-label={t('widgets.trendHistory.later')}
          title={t('widgets.trendHistory.later')}
          disabled={!window}
          onClick={() => onShift(1)}
        >
          <ChevronRight className={icon} aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={buttonClass}
          aria-label={t('widgets.trendHistory.zoomOut')}
          title={t('widgets.trendHistory.zoomOut')}
          onClick={onZoomOut}
        >
          <ZoomOut className={icon} aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          aria-expanded={Boolean(custom)}
          className={cn(buttonClass, custom && activeClass)}
          aria-label={t('widgets.trendHistory.custom')}
          title={t('widgets.trendHistory.custom')}
          onClick={openCustom}
        >
          <CalendarRange className={icon} aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          className={buttonClass}
          aria-label={t('widgets.trendHistory.export')}
          title={t('widgets.trendHistory.export')}
          disabled={exporting}
          onClick={onExport}
        >
          <Download className={icon} aria-hidden="true" />
        </Button>
        <span className="ml-auto min-w-0 truncate pl-[0.4em] text-hmi-text-muted" role="status">
          {exporting
            ? t('widgets.trendHistory.exporting')
            : loading
              ? t('widgets.trendHistory.loading')
              : (message ?? (window ? '' : t('widgets.trendHistory.dragHint')))}
        </span>
      </div>
      {custom && (
        <form
          className="absolute top-full left-0 z-30 mt-[0.3em] flex flex-wrap items-end gap-[0.5em] rounded-md border border-hmi-border bg-hmi-surface p-[0.6em] shadow-md"
          onSubmit={(event) => {
            event.preventDefault()
            if (!customValid) return
            onRange({ from: customFrom, to: Math.min(customTo, Date.now()) })
            setCustom(null)
          }}
        >
          <label className="flex flex-col gap-[0.2em] text-hmi-text-muted">
            {t('widgets.trendHistory.from')}
            <input
              type="datetime-local"
              value={custom.from}
              onChange={(event) => setCustom({ ...custom, from: event.target.value })}
              className="rounded-sm border border-hmi-border bg-hmi-surface px-[0.4em] py-[0.2em] text-hmi-text"
            />
          </label>
          <label className="flex flex-col gap-[0.2em] text-hmi-text-muted">
            {t('widgets.trendHistory.to')}
            <input
              type="datetime-local"
              value={custom.to}
              onChange={(event) => setCustom({ ...custom, to: event.target.value })}
              className="rounded-sm border border-hmi-border bg-hmi-surface px-[0.4em] py-[0.2em] text-hmi-text"
            />
          </label>
          <Button type="submit" size="sm" disabled={!customValid} className="h-[2em] px-[0.8em] text-[1em]">
            {t('widgets.trendHistory.apply')}
          </Button>
        </form>
      )}
    </div>
  )
}
