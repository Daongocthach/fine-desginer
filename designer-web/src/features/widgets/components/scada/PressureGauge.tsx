import { useId } from 'react'
import type { PressureGaugeProps } from '../../types/scada-components.types'
import { cn } from '@/utils/cn'
import { formatWidgetNumber } from '@/features/widgets/utils/widget-values.utils'

export function PressureGauge({
  value,
  min = 0,
  max = 10,
  unit = 'bar',
  tagCode = 'PT-201',
  className,
  style,
  fit = false,
  valueText,
  id: customId,
}: PressureGaugeProps) {
  const reactId = useId()
  const uid = (customId || reactId).replace(/[:]/g, '_')

  const lower = Number.isFinite(min) ? min : 0
  const upper = Number.isFinite(max) && max > lower ? max : lower + 100
  const clamped = Math.max(lower, Math.min(upper, Number.isFinite(value) ? value : lower))
  // Range is 240 degrees total: -120 deg (min) to +120 deg (max)
  const angle = -120 + ((clamped - lower) / (upper - lower)) * 240

  return (
    <div className={cn('relative inline-flex flex-col items-center select-none', className)} style={style}>
      <svg
        viewBox="0 0 140 160"
        className={fit ? 'h-full w-full drop-shadow-md' : 'h-auto w-full max-w-full drop-shadow-md'}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={`${tagCode} - ${clamped} ${unit}`}
      >
        <defs>
          {/* Chrome bezel rim gradient */}
          <linearGradient id={`${uid}-chromeBezel`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="25%" stopColor="#cbd5e1" />
            <stop offset="50%" stopColor="#64748b" />
            <stop offset="75%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>

          {/* Dial face inner drop shadow */}
          <radialGradient id={`${uid}-dialShade`} cx="50%" cy="50%" r="50%">
            <stop offset="85%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </radialGradient>
        </defs>

        {/* Bottom threaded process stem connection */}
        <rect x="65" y="118" width="10" height="16" fill="#64748b" stroke="#334155" strokeWidth="1" />
        <rect x="62" y="130" width="16" height="6" rx="1" fill="#94a3b8" stroke="#334155" strokeWidth="1" />

        {/* Gauge Outer Metallic Case & Bezel */}
        <circle cx="70" cy="65" r="54" fill={`url(#${uid}-chromeBezel)`} stroke="#1e293b" strokeWidth="2" />
        <circle cx="70" cy="65" r="49" fill="#0f172a" stroke="#475569" strokeWidth="1" />

        {/* Dial Face Plate */}
        <circle cx="70" cy="65" r="46" fill={`url(#${uid}-dialShade)`} />

        {/* Scale Arc Ticks & Numbers */}
        <g data-gauge-scale="true">
          {/* Green normal zone arc (0 to 6 bar) */}
          <circle
            cx="70"
            cy="65"
            r="38"
            fill="none"
            stroke="#22c55e"
            strokeWidth="2.5"
            strokeDasharray="95 240"
            strokeDashoffset="60"
            opacity="0.8"
          />
          {/* Red warning zone arc (6 to 10 bar) */}
          <circle
            cx="70"
            cy="65"
            r="38"
            fill="none"
            stroke="#ef4444"
            strokeWidth="2.5"
            strokeDasharray="65 240"
            strokeDashoffset="-35"
            opacity="0.8"
          />

          {/* Tick positions and labels follow the configured measurement range. */}
          {Array.from({ length: 31 }, (_, index) => {
            const radians = ((-120 + index * 8) * Math.PI) / 180
            const major = index % 6 === 0
            const point = (radius: number) => ({
              x: 70 + Math.sin(radians) * radius,
              y: 65 - Math.cos(radians) * radius,
            })
            const outer = point(42)
            const inner = point(major ? 36 : 39)
            const label = point(29)
            const tickValue = lower + ((upper - lower) * index) / 30
            return (
              <g key={index}>
                <line
                  x1={inner.x}
                  y1={inner.y}
                  x2={outer.x}
                  y2={outer.y}
                  stroke="#334155"
                  strokeWidth={major ? 1.2 : 0.6}
                />
                {major && (
                  <text
                    x={label.x}
                    y={label.y}
                    dy="0.35em"
                    fontSize="7"
                    fontWeight="700"
                    fill="#334155"
                    fontFamily="monospace"
                    textAnchor="middle"
                  >
                    {Number(tickValue.toPrecision(5))}
                  </text>
                )}
              </g>
            )
          })}

          {/* Unit caption inside dial */}
          <text x="70" y="56" fontSize="7" fontWeight="600" fill="#64748b" fontFamily="system-ui" textAnchor="middle">
            {unit}
          </text>
        </g>

        {/* Rotating Needle (Smooth CSS transform) */}
        <g
          data-gauge-needle="true"
          style={{
            transformOrigin: '70px 65px',
            transform: `rotate(${angle}deg)`,
            transition: 'transform 400ms cubic-bezier(0.4, 0, 0.2, 1)',
          }}
        >
          {/* Needle shadow */}
          <line
            x1="72"
            y1="67"
            x2="72"
            y2="33"
            stroke="#000000"
            strokeWidth="2.5"
            strokeOpacity="0.3"
            strokeLinecap="round"
          />
          {/* Red indicator needle */}
          <line x1="70" y1="73" x2="70" y2="31" stroke="#dc2626" strokeWidth="2" strokeLinecap="round" />
          <polygon points="70,27 68,34 72,34" fill="#dc2626" />
        </g>

        {/* Center needle hub brass cap */}
        <circle cx="70" cy="65" r="5" fill="#1e293b" />
        <circle cx="70" cy="65" r="3" fill="#cbd5e1" />

        {/* Glass reflection glare */}
        <path d="M34 50 A46 46 0 0 1 106 50 Z" fill="#ffffff" fillOpacity="0.22" />

        {/* Tag code plate */}
        <text
          x="70"
          y="18"
          fill="var(--hmi-text)"
          fontSize="10"
          fontWeight="800"
          textAnchor="middle"
          fontFamily="monospace"
        >
          {tagCode}
        </text>

        {/* Digital value box */}
        <rect x="36" y="138" width="68" height="20" rx="3" fill="#020617" stroke="#475569" strokeWidth="1" />
        <text x="70" y="152" fill="#f8fafc" fontSize="11" fontWeight="700" textAnchor="middle" fontFamily="monospace">
          {valueText ?? formatWidgetNumber(clamped)}{' '}
          <tspan fontSize="9" fill="#94a3b8">
            {unit}
          </tspan>
        </text>
      </svg>
    </div>
  )
}
