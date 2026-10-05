import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { widgetFontStyle } from '../utils/widget-values.utils'

export function TextWidget({ widget, value }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const text = value ?? config.text ?? config.label ?? t('designer.palette.items.TEXT')
  const fontSize = typeof config.fontSize === 'number' ? config.fontSize : 16
  const colorStr = typeof config.color === 'string' && config.color !== '#f8fafc' ? config.color : undefined
  const align = config.align === 'left' || config.align === 'right' ? config.align : 'center'
  const verticalAlign =
    config.verticalAlign === 'top' ? 'flex-start' : config.verticalAlign === 'bottom' ? 'flex-end' : 'center'
  const wrap = config.wrap !== false
  const ellipsis = config.textOverflow === 'ellipsis'

  return (
    <div
      className="text-slate-900 dark:text-slate-100"
      style={{
        color: colorStr,
        background: typeof config.background === 'string' ? config.background : undefined,
        fontSize,
        ...widgetFontStyle(config),
        textAlign: align,
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        display: 'flex',
        alignItems: verticalAlign,
        justifyContent: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center',
        whiteSpace: wrap ? 'pre-wrap' : 'pre',
      }}
    >
      {ellipsis ? (
        <span
          className="min-w-0 max-w-full overflow-hidden text-ellipsis"
          style={{ whiteSpace: wrap ? 'pre-wrap' : 'pre' }}
        >
          {String(text)}
        </span>
      ) : (
        String(text)
      )}
    </div>
  )
}
