import { useId } from 'react'
import { isGradientPaint, paintFallbackColor, useSvgPaint } from '@/common/utils/color-paint.utils'
import type { RawWaterBasinProps } from '../../types/scada-components.types'
import { cn } from '@/utils/cn'

export function RawWaterBasin({
  level,
  waterColor = '#0284c7',
  waveEnabled = true,
  label = 'BỂ NƯỚC THÔ',
  tagCode = 'LT-101',
  transmitterValue = '2.1 m',
  className,
  style,
  fit = false,
  labelColor = 'var(--hmi-text-secondary)',
  id: customId,
}: RawWaterBasinProps) {
  const reactId = useId()
  const uid = (customId || reactId).replace(/[:]/g, '_')
  const waterPaint = useSvgPaint(waterColor, `${uid}-water`)
  const waterSolid = paintFallbackColor(waterColor, '#0284c7')
  const isGradientWater = isGradientPaint(waterColor)
  const labelPaint = useSvgPaint(labelColor, `${uid}-label`)

  const clampedLevel = Math.max(0, Math.min(100, Number.isFinite(level) ? level : 0))

  // Basin interior dimensions
  const basinX = 38
  const basinY = 56
  const basinWidth = 164
  const basinHeight = 176

  const fillHeight = (clampedLevel / 100) * basinHeight
  const liquidY = basinY + basinHeight - fillHeight

  return (
    <div className={cn('relative inline-flex flex-col items-center select-none', className)} style={style}>
      <svg
        viewBox="0 0 250 260"
        className={fit ? 'h-full w-full drop-shadow-md' : 'h-auto w-full max-w-full drop-shadow-md'}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={`${label} - ${clampedLevel}%`}
      >
        <defs>
          <linearGradient id={`${uid}-concreteGrad`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#94a3b8" />
            <stop offset="40%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>

          <linearGradient id={`${uid}-basinBevel`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>

          <linearGradient id={`${uid}-basinWaterDepth`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#7dd3fc" />
            <stop offset="25%" stopColor={waterSolid} />
            <stop offset="100%" stopColor="#0369a1" />
          </linearGradient>
          {waterPaint.defs}
          {labelPaint.defs}

          <clipPath id={`${uid}-basinClip`}>
            <rect x={basinX} y={basinY} width={basinWidth} height={basinHeight} rx="4" />
          </clipPath>
        </defs>

        <style>
          {`
            @keyframes ${uid}-basinWave {
              0% { transform: translateX(0); }
              100% { transform: translateX(-60px); }
            }
            .${uid}-wave {
              animation: ${uid}-basinWave 2.8s linear infinite;
            }
            @media (prefers-reduced-motion: reduce) {
              .${uid}-wave {
                animation: none !important;
              }
            }
          `}
        </style>

        {/* 1. BASIN CONCRETE STRUCTURE (THÀNH BỂ BÊ TÔNG 3D) */}
        {/* Foundation base plate */}
        <path d="M16 232 L224 232 L216 248 L24 248 Z" fill="#334155" stroke="#1e293b" strokeWidth="1.5" />
        <rect x="18" y="246" width="204" height="4" fill="#0f172a" />

        {/* Outer basin thick walls */}
        <rect
          x="26"
          y="44"
          width="188"
          height="194"
          rx="6"
          fill={`url(#${uid}-concreteGrad)`}
          stroke="#334155"
          strokeWidth="2"
        />
        <rect x="28" y="46" width="184" height="6" fill="#cbd5e1" fillOpacity="0.6" />

        {/* 2. BASIN INTERIOR LIQUID (KHOANG CHỨA NƯỚC CẮT LỚP) */}
        {/* Basin back wall */}
        <rect x={basinX} y={basinY} width={basinWidth} height={basinHeight} rx="4" fill="#1e293b" />

        {/* Liquid Water Fill */}
        <g clipPath={`url(#${uid}-basinClip)`}>
          {clampedLevel > 0 && (
            <g>
              <rect
                x={basinX}
                y={liquidY}
                width={basinWidth}
                height={fillHeight}
                fill={isGradientWater ? waterPaint.paint : `url(#${uid}-basinWaterDepth)`}
              />
              {/* Animated surface wave */}
              {waveEnabled && (
                <g className={`${uid}-wave`} style={{ transform: `translateY(${liquidY}px)` }}>
                  <path
                    d="M-30 0 C-15 4, 0 -4, 15 0 C30 4, 45 -4, 60 0 C75 4, 90 -4, 105 0 C120 4, 135 -4, 150 0 C165 4, 180 -4, 195 0 C210 4, 225 -4, 240 0 C255 4, 270 -4, 285 0 L285 8 L-30 8 Z"
                    fill="#ffffff"
                    fillOpacity="0.4"
                  />
                </g>
              )}
            </g>
          )}

          {/* Glass glare highlight */}
          <path
            d={`M${basinX + 2} ${basinY + 2} L${basinX + 34} ${basinY + 2} L${basinX + 6} ${basinY + basinHeight - 2} L${basinX + 2} ${basinY + basinHeight - 2} Z`}
            fill="#ffffff"
            fillOpacity="0.2"
          />
        </g>

        {/* 3. LEVEL TRANSMITTER PROBE (CẢM BIẾN MỨC LT-101 THẢ CHÌM) */}
        <g id="transmitter-probe">
          {/* Probe hanger bar */}
          <rect x="74" y="36" width="18" height="12" rx="2" fill="#0f172a" stroke="#475569" strokeWidth="1" />
          {/* Measuring column with white graduation ticks */}
          <rect x="79" y="48" width="8" height="178" rx="2" fill="#0f172a" stroke="#334155" strokeWidth="1" />
          {[0, 20, 40, 60, 80, 100, 120, 140, 160].map((tickY, i) => (
            <line
              key={i}
              x1="81"
              y1={58 + tickY}
              x2="85"
              y2={58 + tickY}
              stroke="#ffffff"
              strokeWidth="1.2"
              opacity="0.85"
            />
          ))}
          {/* Probe bottom weight sensor */}
          <circle cx="83" cy="226" r="5" fill="#38bdf8" stroke="#0284c7" strokeWidth="1.5" />
        </g>

        {/* 4. DIGITAL INSTRUMENT READOUT BADGE */}
        <g id="transmitter-display" transform="translate(136, 108)">
          <rect x="-36" y="-22" width="72" height="18" rx="3" fill="#0f172a" stroke="#64748b" strokeWidth="1" />
          <text x="0" y="-9" fill="#94a3b8" fontSize="10" fontWeight="700" textAnchor="middle" fontFamily="monospace">
            {tagCode}
          </text>
          <rect x="-40" y="0" width="80" height="24" rx="4" fill="#020617" stroke="#38bdf8" strokeWidth="1.2" />
          <text x="0" y="17" fill="#38bdf8" fontSize="14" fontWeight="800" textAnchor="middle" fontFamily="monospace">
            {transmitterValue}
          </text>
        </g>

        {/* 5. RIGHT OUTLET FLANGE (ỐNG XẢ ĐÁY SANG BƠM) */}
        <g id="outlet-stub">
          <rect x="214" y="176" width="14" height="26" fill="#64748b" stroke="#334155" strokeWidth="1.5" />
          <rect x="228" y="168" width="8" height="42" rx="2" fill="#94a3b8" stroke="#334155" strokeWidth="1.5" />
          <circle cx="232" cy="174" r="2" fill="#fff" />
          <circle cx="232" cy="189" r="2" fill="#fff" />
          <circle cx="232" cy="204" r="2" fill="#fff" />
        </g>

        {/* 6. BASIN LABEL */}
        <text
          x="120"
          y="32"
          fill={labelPaint.paint}
          fontSize="13"
          fontWeight="800"
          textAnchor="middle"
          letterSpacing="0.08em"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          {label}
        </text>
      </svg>
    </div>
  )
}
