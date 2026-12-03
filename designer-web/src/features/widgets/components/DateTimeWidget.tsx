import { cn } from '@/utils/cn'
import { paintToCss } from '@/common/utils/color-paint.utils'
import { useEffect, useState } from 'react'
import type { WidgetComponentProps } from '../types'
import { basicFontStyle, widgetText as text } from '../utils/widget-values.utils'
import { DEFAULT_DATE_TIME_FORMAT, formatDateTime, resolveDisplayDate } from '../utils/date-time-widget.utils'

/** Current time in ms, refreshed every second while `enabled`. */
function useNow(enabled: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!enabled) return
    const timer = window.setInterval(() => setNow(Date.now()), 1_000)
    return () => window.clearInterval(timer)
  }, [enabled])
  return now
}

export function DateTimeWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const configured = text(config.text)
  const timeSource = typeof config.timeSource === 'string' ? config.timeSource : 'realtime'
  const hasCustomTime = timeSource === 'custom' && Boolean(config.customTime)
  const hasBoundValue = value !== undefined && value !== null && value !== ''
  const isRealtime = !configured && !hasCustomTime && !hasBoundValue

  // WidgetRenderer is memoized, so parent renders no longer refresh the clock;
  // it ticks on its own and only this widget re-renders when in realtime mode.
  const now = useNow(isRealtime)

  const hasCustomTextColor = typeof config.textColor === 'string'
  const fontSize = typeof config.fontSize === 'number' ? config.fontSize : undefined
  const bold = config.bold === true
  const textAlign = typeof config.textAlign === 'string' ? config.textAlign : 'center'

  const displayDate = resolveDisplayDate({
    value,
    timeSource,
    customTime: config.customTime,
    timeOffsetMinutes: typeof config.timeOffsetMinutes === 'number' ? config.timeOffsetMinutes : undefined,
    now,
  })

  const formatPattern =
    typeof config.format === 'string' && config.format.trim()
      ? config.format === 'custom' && typeof config.customFormat === 'string' && config.customFormat.trim()
        ? config.customFormat.trim()
        : config.format.trim()
      : DEFAULT_DATE_TIME_FORMAT

  if (config.layout === 'stacked' || config.format === 'stacked') {
    const timeStr = configured || formatDateTime(displayDate, 'HH:mm:ss')
    const dateStr = formatDateTime(displayDate, 'DD/MM/YYYY')
    const dateColor = typeof config.dateColor === 'string' ? config.dateColor : undefined

    return (
      <div
        className={cn(
          'flex h-full w-full select-none items-center px-2',
          textAlign === 'left' && 'justify-start',
          textAlign === 'right' && 'justify-end',
          textAlign === 'center' && 'justify-center',
        )}
      >
        <div
          className={cn(
            'flex flex-col justify-center leading-tight',
            textAlign === 'left' && 'items-start text-left',
            textAlign === 'right' && 'items-end text-right',
            textAlign === 'center' && 'items-center text-center',
          )}
        >
          {config.dateFirst === true && (
            <span className="font-mono text-xs text-hmi-text-muted" style={paintToCss(dateColor, 'text')}>
              {dateStr}
            </span>
          )}
          <span
            className={cn('font-mono text-sm tracking-tight text-hmi-text ', bold ? 'font-bold' : 'font-semibold')}
            style={{
              ...(hasCustomTextColor ? paintToCss(text(config.textColor), 'text') : {}),
              ...basicFontStyle(config),
              fontSize: fontSize ?? 15,
            }}
          >
            {timeStr}
          </span>
          {config.dateFirst !== true && (
            <span className="font-mono text-2xs text-hmi-text-muted" style={paintToCss(dateColor, 'text')}>
              {dateStr}
            </span>
          )}
        </div>
      </div>
    )
  }

  const displayText = configured || formatDateTime(displayDate, formatPattern)

  return (
    <div
      className={cn(
        'flex h-full w-full items-center font-mono text-hmi-text-secondary px-2',
        !fontSize && 'text-sm',
        bold ? 'font-bold' : 'font-medium',
        textAlign === 'left' && 'justify-start text-left',
        textAlign === 'right' && 'justify-end text-right',
        textAlign === 'center' && 'justify-center text-center',
      )}
      style={{
        ...(hasCustomTextColor ? paintToCss(text(config.textColor), 'text') : {}),
        ...basicFontStyle(config),
      }}
    >
      <span>{displayText}</span>
    </div>
  )
}
