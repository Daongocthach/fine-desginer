import { useId } from 'react'
import type { PressureGaugeProps } from '../../types/scada-components.types'
import { cn } from '@/utils/cn'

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

  // Clamp gauge reading
  const clamped = Math.max(min, Math.min(max, Number.isFinite(value) ? value : min))
  // Range is 240 degrees total: -120 deg (min) to +120 deg (max)
  const angle = -120 + ((clamped - min) / Math.max(1, max - min)) * 240

  return (
    <div
      className={cn('relative inline-flex flex-col items-center select-none', className)}
      style={style}
    >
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
        <g id="dial-ticks">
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

          {/* Dial major tick numbers */}
          <text x="44" y="90" fontSize="8" fontWeight="700" fill="#334155" fontFamily="monospace" textAnchor="middle">0</text>
          <text x="38" y="68" fontSize="8" fontWeight="700" fill="#334155" fontFamily="monospace" textAnchor="middle">2</text>
          <text x="48" y="48" fontSize="8" fontWeight="700" fill="#334155" fontFamily="monospace" textAnchor="middle">4</text>
          <text x="70" y="38" fontSize="8" fontWeight="700" fill="#334155" fontFamily="monospace" textAnchor="middle">6</text>
          <text x="92" y="48" fontSize="8" fontWeight="700" fill="#334155" fontFamily="monospace" textAnchor="middle">8</text>
          <text x="98" y="68" fontSize="8" fontWeight="700" fill="#ef4444" fontFamily="monospace" textAnchor="middle">10</text>

          {/* Unit caption inside dial */}
          <text x="70" y="56" fontSize="7" fontWeight="600" fill="#64748b" fontFamily="system-ui" textAnchor="middle">
            {unit}
          </text>
        </g>

        {/* Rotating Needle (Smooth CSS transform) */}
        <g
          id="gauge-needle"
          style={{
            transformOrigin: '70px 65px',
            transform: `rotate(${angle}deg)`,
            transition: 'transform 400ms cubic-bezier(0.4, 0, 0.2, 1)',
          }}
        >
          {/* Needle shadow */}
          <line x1="72" y1="67" x2="72" y2="33" stroke="#000000" strokeWidth="2.5" strokeOpacity="0.3" strokeLinecap="round" />
          {/* Red indicator needle */}
          <line x1="70" y1="73" x2="70" y2="31" stroke="#dc2626" strokeWidth="2" strokeLinecap="round" />
          <polygon points="70,27 68,34 72,34" fill="#dc2626" />
        </g>

        {/* Center needle hub brass cap */}
        <circle cx="70" cy="65" r="5" fill="#1e293b" />
        <circle cx="70" cy="65" r="3" fill="#cbd5e1" />

        {/* Glass reflection glare */}
        <path
          d="M34 50 A46 46 0 0 1 106 50 Z"
          fill="#ffffff"
          fillOpacity="0.22"
        />

        {/* Tag code plate */}
        <text
          x="70"
          y="18"
          fill="#0f172a"
          fontSize="10"
          fontWeight="800"
          textAnchor="middle"
          fontFamily="monospace"
        >
          {tagCode}
        </text>

        {/* Digital value box */}
        <rect x="36" y="138" width="68" height="20" rx="3" fill="#020617" stroke="#475569" strokeWidth="1" />
        <text
          x="70"
          y="152"
          fill="#f8fafc"
          fontSize="11"
          fontWeight="700"
          textAnchor="middle"
          fontFamily="monospace"
        >
          {valueText ?? clamped.toFixed(1)} <tspan fontSize="9" fill="#94a3b8">{unit}</tspan>
        </text>
      </svg>
    </div>
  )
}
