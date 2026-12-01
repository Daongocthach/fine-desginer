import { useSvgPaint } from '@/common/utils/color-paint.utils'

export function RadioDot({
  checked,
  size,
  active,
  inactive,
  dotColor,
}: {
  checked: boolean
  size?: number | string
  active: string
  inactive: string
  dotColor?: string
}) {
  const activePaint = useSvgPaint(active, 'radio-on')
  const inactivePaint = useSvgPaint(inactive, 'radio-off')
  const dotPaint = useSvgPaint(dotColor || active, 'radio-dot')
  const defs =
    activePaint.defs || inactivePaint.defs || dotPaint.defs ? (
      <defs>
        {activePaint.defs}
        {inactivePaint.defs}
        {dotPaint.defs}
      </defs>
    ) : null

  if (size !== undefined) {
    const numSize = typeof size === 'number' ? size : 20
    return (
      <svg
        viewBox="0 0 100 100"
        className="shrink-0 select-none pointer-events-none"
        style={{ width: numSize, height: numSize }}
        aria-hidden="true"
      >
        {defs}
        <circle
          cx="50"
          cy="50"
          r="44"
          className="fill-hmi-surface "
          stroke={checked ? activePaint.paint : inactivePaint.paint}
          strokeWidth="8"
        />
        {checked ? <circle cx="50" cy="50" r="24" fill={dotPaint.paint} /> : null}
      </svg>
    )
  }

  return (
    <svg
      viewBox="0 0 100 100"
      className="aspect-square max-h-full max-w-full w-full h-auto shrink-0 select-none pointer-events-none"
      style={{ width: '100%', height: 'auto', maxWidth: '100%', maxHeight: '100%' }}
      aria-hidden="true"
    >
      {defs}
      <circle
        cx="50"
        cy="50"
        r="44"
        className="fill-hmi-surface "
        stroke={checked ? activePaint.paint : inactivePaint.paint}
        strokeWidth="8"
      />
      {checked ? <circle cx="50" cy="50" r="24" fill={dotPaint.paint} /> : null}
    </svg>
  )
}
