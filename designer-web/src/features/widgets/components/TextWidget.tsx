import type { WidgetComponentProps } from '../registry/widget-registry'

export default function TextWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const text = value ?? config.text ?? config.label ?? 'Văn bản'
  const fontSize = typeof config.fontSize === 'number' ? config.fontSize : 16
  const color = typeof config.color === 'string' ? config.color : 'inherit'
  const align = config.align === 'left' || config.align === 'right' ? config.align : 'center'

  return (
    <div
      style={{
        color,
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
