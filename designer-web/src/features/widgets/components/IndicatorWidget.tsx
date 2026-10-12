import { HMI_COLORS } from '../constants/hmi-colors.constants'
import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { basicFontStyle, isActiveState } from '../utils/widget-values.utils'
import { bindingDataState, isStrictData } from '../utils/data-state.utils'

export function IndicatorWidget({ widget, value, tagSnapshot }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const strict = isStrictData(config)
  const stateFrom = typeof config.stateFrom === 'string' ? config.stateFrom : 'value'

  let active = false
  let isNoData = false

  if (strict) {
    const boundProp =
      (widget.bindings ?? []).find(
        (b) => (b.property === 'value' || b.property === 'state') && b.bindingType !== 'WRITE' && Boolean(b.tagId),
      )?.property || 'value'

    const dataState = bindingDataState(widget, boundProp, tagSnapshot)
    if (dataState === 'unbound' || dataState === 'pending') {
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
