import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'

export function TextWidget({ widget, value }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const text = value ?? config.text ?? config.label ?? t('designer.palette.items.TEXT')
  const fontSize = typeof config.fontSize === 'number' ? config.fontSize : 16
  const colorStr = typeof config.color === 'string' && config.color !== '#f8fafc' ? config.color : undefined
  const align = config.align === 'left' || config.align === 'right' ? config.align : 'center'

  return (
    <div
      className="text-slate-900 dark:text-slate-100"
      style={{
        color: colorStr,
        background: typeof config.background === 'string' ? config.background : undefined,
        fontSize,
        textAlign: align,
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center',
        whiteSpace: 'pre-wrap',
      }}
    >
      {String(text)}
    </div>
  )
}
