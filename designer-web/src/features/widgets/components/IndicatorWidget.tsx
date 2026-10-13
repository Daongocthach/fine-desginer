import { HMI_COLORS } from '../constants/hmi-colors.constants'
import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { basicFontStyle, isActiveState } from '../utils/widget-values.utils'
import { bindingDataState, isStrictData } from '../utils/data-state.utils'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { SampleValueMarker } from './SampleData'

export function IndicatorWidget({ widget, value, tagSnapshot, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const strict = isStrictData(config)
  const stateFrom = typeof config.stateFrom === 'string' ? config.stateFrom : 'value'

  const sampleAllowed = useWidgetSampleMode(runtime)
  let active = false
  let isNoData = false
  let isSample = false

  if (strict) {
    const boundProp =
      (widget.bindings ?? []).find(
        (b) => (b.property === 'value' || b.property === 'state') && b.bindingType !== 'WRITE' && Boolean(b.tagId),
      )?.property || 'value'

    const dataState = bindingDataState(widget, boundProp, tagSnapshot)
    if (dataState === 'unbound' && sampleAllowed && config.sampleValue !== undefined && config.sampleValue !== '') {
      // Designer/preview illustration only; runtime never shows a sample state.
      isSample = true
      active = isActiveState(config.sampleValue)
    } else if (dataState === 'unbound' || dataState === 'pending') {
      isNoData = true
    } else if (dataState !== 'bad' && dataState !== 'uncertain') {
      // good
      if (stateFrom === 'quality') {
        active = true
      } else {
        active = isActiveState(value)
      }
    }
  } else {
    active = isActiveState(value ?? config.active ?? config.state)
  }

  const colorOn = typeof config.colorOn === 'string' ? config.colorOn : HMI_COLORS.ok
  const colorOff = typeof config.colorOff === 'string' ? config.colorOff : strict ? HMI_COLORS.bad : '#475569'
  const colorNoData = typeof config.colorNoData === 'string' ? config.colorNoData : HMI_COLORS.neutral

  const color = typeof config.color === 'string' ? config.color : isNoData ? colorNoData : active ? colorOn : colorOff

  const label = typeof config.label === 'string' ? config.label : t('widgets.fallback.status')
  const showStateText = config.showStateText === true || (strict && config.showStateText !== false)

  const stateLabels = (config.stateLabels as Record<string, { label?: string }> | undefined) ?? {}
  const onText = stateLabels.on?.label || t('widgets.connection.online', 'Online')
  const offText = stateLabels.off?.label || t('widgets.connection.offline', 'Offline')
  const noDataText = stateLabels.noData?.label || t('widgets.connection.noData', 'Chưa có dữ liệu')

  const stateText = isNoData ? noDataText : active ? onText : offText

  if (config.layout === 'stacked') {
    return (
      <div
        className="flex h-full w-full items-center gap-2.5 px-1.5"
        role="status"
        style={{
          color: typeof config.textColor === 'string' ? config.textColor : undefined,
          ...basicFontStyle(config),
        }}
      >
        <span
          className="relative inline-block shrink-0 rounded-full"
          style={{
            width: 18,
            height: 18,
            background: isNoData ? 'transparent' : `radial-gradient(circle at 35% 35%, #ffffff99, ${color} 55%)`,
            border: isNoData ? `2px solid ${color}` : undefined,
            boxShadow: isNoData ? undefined : `0 0 10px ${color}, 0 0 2px ${color}`,
          }}
          aria-hidden="true"
        />
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate font-medium">{label}</span>
          <span className="flex items-center gap-1.5 truncate text-[0.92em] font-semibold" style={{ color }}>
            <span
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ background: color }}
              aria-hidden="true"
            />
            <span className={isSample ? 'italic' : undefined}>{stateText}</span>
            {isSample && <SampleValueMarker />}
          </span>
        </span>
      </div>
    )
  }

  return (
    <div
      className="flex h-full w-full items-center gap-2 px-2"
      role="status"
      style={{
        color: typeof config.textColor === 'string' ? config.textColor : undefined,
        ...basicFontStyle(config),
      }}
    >
      <span
        className={`inline-block rounded-full shrink-0 ${isNoData ? 'border-2 border-hmi-border bg-transparent' : ''}`}
        style={{
          width: 12,
          height: 12,
          backgroundColor: isNoData ? 'transparent' : color,
          borderColor: isNoData ? color : undefined,
          boxShadow: isNoData ? undefined : `0 0 8px ${color}`,
        }}
        aria-hidden="true"
      />
      <span className="truncate font-medium">{label}</span>
      {showStateText && (
        <span className="truncate text-[10px] font-semibold opacity-80" style={{ color }}>
          ({stateText})
        </span>
      )}
    </div>
  )
}
