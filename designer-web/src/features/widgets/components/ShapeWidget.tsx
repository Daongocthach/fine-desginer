import type { WidgetComponentProps } from '../registry/widget-registry'

export default function ShapeWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const type = widget.type.toUpperCase()
  const stroke = typeof config.stroke === 'string' ? config.stroke : '#475569'
  const fill = typeof config.fill === 'string' ? config.fill : 'transparent'
  if (type === 'LINE')
    return (
      <div
        style={{
          width: '100%',
          height: Math.max(1, typeof config.strokeWidth === 'number' ? config.strokeWidth : 2),
          backgroundColor: stroke,
        }}
      />
    )
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        backgroundColor: fill,
        border: `1px solid ${stroke}`,
        borderRadius: type === 'ELLIPSE' ? '9999px' : 4,
      }}
    />
  )
}
