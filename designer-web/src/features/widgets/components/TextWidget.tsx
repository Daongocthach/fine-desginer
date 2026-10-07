import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { resolveTextStyle, textBoxStyle, type TextStyle } from '../utils/text-style.utils'

/** The text box drawn by a TEXT widget and by every table cell. */
export function TextBox({
  style,
  text,
  inheritColor = false,
}: {
  style: TextStyle
  text: string
  /** Without a color of its own, inherit it (table cells) instead of using the theme text color. */
  inheritColor?: boolean
}) {
  return (
    <div
      className={style.color || inheritColor ? undefined : 'text-slate-900 dark:text-slate-100'}
      style={textBoxStyle(style)}
    >
      {style.ellipsis ? (
        <span
          className="block min-w-0 max-w-full overflow-hidden text-ellipsis"
          style={{ whiteSpace: style.wrap ? 'pre-wrap' : 'pre' }}
        >
          {text}
        </span>
      ) : (
        text
      )}
    </div>
  )
}

export function TextWidget({ widget, value }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const text = value ?? config.text ?? config.label ?? t('designer.palette.items.TEXT')
  // The widget frame (WidgetRenderer) already paints `background`; the text box stays transparent.
  return <TextBox style={{ ...resolveTextStyle(config), background: undefined }} text={String(text)} />
}
