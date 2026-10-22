import { useId } from 'react'
import type { FlowMeterProps } from '../../types/scada-components.types'
import { cn } from '@/utils/cn'
import { formatWidgetNumber } from '@/features/widgets/utils/widget-values.utils'

export function FlowMeter({
  value,
  unit = 'm³/h',
  tagCode = 'FT-101',
  className,
  style,
  fit = false,
  valueText,
  id: customId,
}: FlowMeterProps) {
  const reactId = useId()
  const uid = (customId || reactId).replace(/[:]/g, '_')

  const clamped = Number.isFinite(value) ? value : 0

  return (
    <div className={cn('relative inline-flex flex-col items-center select-none', className)} style={style}>
      <svg
        viewBox="0 0 110 130"
        className={fit ? 'h-full w-full drop-shadow-md' : 'h-auto w-full max-w-full drop-shadow-md'}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={`${tagCode} - ${clamped} ${unit}`}
      >
        <defs>
          <linearGradient id={`${uid}-headGrad`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="40%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#0369a1" />
          </linearGradient>
          <linearGradient id={`${uid}-pipeMetal`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#94a3b8" />
            <stop offset="40%" stopColor="#e2e8f0" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
        </defs>

        {/* Inline Pipe Section with Flanges */}
        <g id="inline-pipe">
          <rect x="15" y="90" width="80" height="20" fill={`url(#${uid}-pipeMetal)`} stroke="#334155" strokeWidth="1" />
          {/* Left flange */}
          <rect x="15" y="84" width="8" height="32" rx="1.5" fill="#64748b" stroke="#1e293b" strokeWidth="1" />
          <circle cx="19" cy="90" r="1.5" fill="#fff" />
          <circle cx="19" cy="110" r="1.5" fill="#fff" />
          {/* Right flange */}
          <rect x="87" y="84" width="8" height="32" rx="1.5" fill="#64748b" stroke="#1e293b" strokeWidth="1" />
          <circle cx="91" cy="90" r="1.5" fill="#fff" />
          <circle cx="91" cy="110" r="1.5" fill="#fff" />
          {/* Sensor electrode neck */}
          <rect x="50" y="65" width="10" height="25" fill="#334155" stroke="#1e293b" strokeWidth="1" />
        </g>

        {/* Electronic Transmitter Head (Blue Enclosure) */}
        <g id="transmitter-head">
          <circle cx="55" cy="45" r="28" fill={`url(#${uid}-headGrad)`} stroke="#1e293b" strokeWidth="1.5" />
          <circle cx="55" cy="45" r="24" fill="#0f172a" />
          {/* Glass display face */}
          <circle cx="55" cy="45" r="20" fill="#020617" stroke="#38bdf8" strokeWidth="1" />

          {/* LCD/OLED display */}
          <text x="55" y="38" fill="#94a3b8" fontSize="7" fontWeight="700" textAnchor="middle" fontFamily="monospace">
            {tagCode}
          </text>
          <text x="55" y="52" fill="#38bdf8" fontSize="10" fontWeight="800" textAnchor="middle" fontFamily="monospace">
            {valueText ?? formatWidgetNumber(clamped)}
          </text>
        </g>

        {/* Digital value label plate */}
        <rect x="18" y="112" width="74" height="16" rx="3" fill="#020617" stroke="#334155" strokeWidth="1" />
        <text x="55" y="124" fill="#f8fafc" fontSize="9" fontWeight="700" textAnchor="middle" fontFamily="monospace">
          {valueText ?? formatWidgetNumber(clamped)}{' '}
          <tspan fontSize="7" fill="#94a3b8">
            {unit}
          </tspan>
        </text>
      </svg>
    </div>
  )
}
