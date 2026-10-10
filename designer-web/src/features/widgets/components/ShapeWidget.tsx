import type { WidgetComponentProps } from '../types'

export function ShapeWidget({ widget }: WidgetComponentProps) {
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
  if (type === 'TRIANGLE')
    // Stretches with the widget box; the 1px stroke stays 1px at any size.
    return (
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polygon
          points="50,0.5 99.5,99.5 0.5,99.5"
          fill={fill}
          stroke={stroke}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      </svg>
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
