import type { WidgetComponentProps } from '../types'

/** Fill level of a shape in percent (0–100), or undefined when not set. */
function fillLevelOf(value: unknown): number | undefined {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' && value.trim() ? Number(value) : NaN
  return Number.isFinite(numeric) ? Math.min(100, Math.max(0, numeric)) : undefined
}

export function ShapeWidget({ widget }: WidgetComponentProps) {
  const config = widget.config
  const type = widget.type.toUpperCase()
  const stroke = typeof config.stroke === 'string' ? config.stroke : 'var(--hmi-border)'
  const fill = typeof config.fill === 'string' ? config.fill : 'transparent'
  // Bound `fillLevel`: a liquid/progress fill from the bottom (or left with fillDirection "right").
  const level = fillLevelOf(config.fillLevel)
  const levelColor = typeof config.fillLevelColor === 'string' ? config.fillLevelColor : 'var(--hmi-accent)'
  const horizontal = config.fillDirection === 'right'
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
  if (type === 'TRIANGLE') {
    const clipId = `shape-level-${widget.id}`
    // Stretches with the widget box; the 1px stroke stays 1px at any size.
    return (
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {level !== undefined && (
          <defs>
            <clipPath id={clipId}>
              <polygon points="50,0.5 99.5,99.5 0.5,99.5" />
            </clipPath>
          </defs>
        )}
        <polygon
          points="50,0.5 99.5,99.5 0.5,99.5"
          fill={fill}
          stroke={level === undefined ? stroke : 'none'}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
        {level !== undefined && (
          <>
            <rect
              data-fill-level={level}
              clipPath={`url(#${clipId})`}
              x={0}
              y={horizontal ? 0 : 100 - level}
              width={horizontal ? level : 100}
              height={horizontal ? 100 : level}
              fill={levelColor}
            />
            <polygon
              points="50,0.5 99.5,99.5 0.5,99.5"
              fill="none"
              stroke={stroke}
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
          </>
        )}
      </svg>
    )
  }
  return (
    <div
      style={{
        position: level === undefined ? undefined : 'relative',
        width: '100%',
        height: '100%',
        overflow: level === undefined ? undefined : 'hidden',
        backgroundColor: fill,
        border: `1px solid ${stroke}`,
        borderRadius: type === 'ELLIPSE' ? '9999px' : 4,
      }}
    >
      {level !== undefined && (
        <div
          data-fill-level={level}
          style={{
            position: 'absolute',
            left: 0,
            bottom: 0,
            width: horizontal ? `${level}%` : '100%',
            height: horizontal ? '100%' : `${level}%`,
            backgroundColor: levelColor,
            transition: 'width 0.4s ease, height 0.4s ease',
          }}
        />
      )}
    </div>
  )
}
