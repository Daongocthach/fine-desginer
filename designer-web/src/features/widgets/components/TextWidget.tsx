import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { resolveTextStyle, textBoxStyle, type TextStyle } from '../utils/text-style.utils'
import { useShrinkToFit } from '../hooks/useShrinkToFit'
import { useWidgetViewer } from '../hooks/useWidgetViewer'
import { useRuntimeAuth } from '../hooks/useRuntimeAuth'
import { formatWidgetNumber } from '@/features/widgets/utils/widget-values.utils'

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
  const { containerRef, textRef, fontSize } = useShrinkToFit({
    text,
    style,
    enabled: Boolean(style.shrinkToFit),
  })

  const effectiveStyle = style.shrinkToFit ? { ...style, fontSize } : style

  return (
    <div
      ref={containerRef}
      className={style.color || inheritColor ? undefined : 'text-hmi-text '}
      style={textBoxStyle(effectiveStyle)}
    >
      {style.ellipsis ? (
        <span
          className="block min-w-0 max-w-full overflow-hidden text-ellipsis"
          style={{ whiteSpace: style.wrap ? 'pre-wrap' : 'pre' }}
        >
          {text}
        </span>
      ) : style.shrinkToFit ? (
        <span ref={textRef} className="inline-block whitespace-nowrap" style={{ fontSize }}>
          {text}
        </span>
      ) : (
        text
      )}
    </div>
  )
}

export function TextWidget({ widget, value, runtime }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const viewerContext = useWidgetViewer()
  const auth = useRuntimeAuth()

  let textContent: string
  if (config.textSource === 'authMessage') {
    // Outcome of the last sign-in / registration of the screen; empty until there is one.
    textContent = auth || runtime ? (auth?.message?.text ?? '') : t('widgets.authMessage.placeholder')
  } else if (config.textSource === 'viewer') {
    if (viewerContext) {
      textContent = viewerContext.name || '—'
    } else if (runtime) {
      textContent = '—'
    } else {
      textContent = t('widgets.viewer.placeholder', 'Người vận hành')
    }
  } else if (config.textSource === 'viewerRole') {
    if (viewerContext) {
      textContent = viewerContext.role || '—'
    } else if (runtime) {
      textContent = '—'
    } else {
      textContent = t('widgets.viewerRole.placeholder', 'ROLE')
    }
  } else {
    // A bound number shows with the widget's decimals (default 2).
    textContent =
      typeof value === 'number'
        ? formatWidgetNumber(value, config.decimals)
        : String(value ?? config.text ?? config.label ?? t('designer.palette.items.TEXT'))
  }

  // The widget frame (WidgetRenderer) already paints `background`; the text box stays transparent.
  return <TextBox style={{ ...resolveTextStyle(config), background: undefined }} text={textContent} />
}
