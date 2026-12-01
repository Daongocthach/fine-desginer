import { useId } from 'react'
import { isGradientPaint, paintFallbackColor, useSvgPaint } from '@/common/utils/color-paint.utils'
import type { WaterTankProps } from '../../types/scada-components.types'
import { cn } from '@/utils/cn'

export function WaterTank({
  level,
  waterColor = '#38bdf8',
  waveEnabled = true,
  transitionDurationMs = 600,
  alarmActive = false,
  blinkPeriodMs = 600,
  label = 'BỒN NƯỚC SẠCH',
  tagCode = 'LT-201',
  unit = '%',
  showScale = true,
  className,
  style,
  fit = false,
  valueText,
  id: customId,
}: WaterTankProps) {
  const reactId = useId()
  const uid = (customId || reactId).replace(/[:]/g, '_')
  const waterPaint = useSvgPaint(waterColor, `${uid}-water`)
  const waterSolid = paintFallbackColor(waterColor, '#38bdf8')
  const isGradientWater = isGradientPaint(waterColor)

  // Clamp level strictly between 0 and 100%
  const clampedLevel = Math.max(0, Math.min(100, Number.isFinite(level) ? level : 0))

  // Tank interior dimensions in SVG coordinate space
  // Sight glass window bounds:
  // x: 64, y: 76, width: 152, height: 236
  const windowX = 64
  const windowY = 76
  const windowWidth = 152
  const windowHeight = 236

  // Calculate liquid fill height in pixels
  const fillHeight = (clampedLevel / 100) * windowHeight
  const liquidY = windowY + windowHeight - fillHeight

  return (
    <div className={cn('relative inline-flex flex-col items-center select-none', className)} style={style}>
      <svg
        viewBox="0 0 280 370"
        className={fit ? 'h-full w-full drop-shadow-md' : 'h-auto w-full max-w-full drop-shadow-md'}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={`${label} - ${clampedLevel}%`}
      >
        <defs>
          {/* Ground cast shadow under tank skirt */}
          <ellipse id={`${uid}-groundShadow`} cx="140" cy="352" rx="120" ry="14" fill="#0f172a" fillOpacity="0.35" />

          {/* Stainless steel cylindrical gradient (Specular light reflection on 1/3 right) */}
          <linearGradient id={`${uid}-stainlessCylinder`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#64748b" />
            <stop offset="8%" stopColor="#94a3b8" />
            <stop offset="25%" stopColor="#cbd5e1" />
            <stop offset="50%" stopColor="#e2e8f0" />
            <stop offset="70%" stopColor="#ffffff" />
            <stop offset="85%" stopColor="#cbd5e1" />
            <stop offset="95%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>

          {/* Domed top head gradient */}
          <radialGradient id={`${uid}-domedGrad`} cx="65%" cy="40%" r="65%" fx="65%" fy="40%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="35%" stopColor="#e2e8f0" />
            <stop offset="75%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#475569" />
          </radialGradient>

          {/* Tank skirt / base plate gradient */}
          <linearGradient id={`${uid}-skirtGrad`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="30%" stopColor="#64748b" />
            <stop offset="70%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>

          {/* Sight glass window frame depth shadow */}
          <linearGradient id={`${uid}-windowFrame`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0f172a" stopOpacity="0.4" />
            <stop offset="10%" stopColor="#1e293b" stopOpacity="0.15" />
            <stop offset="90%" stopColor="#ffffff" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.5" />
          </linearGradient>

          {/* Water liquid vertical depth gradient */}
          <linearGradient id={`${uid}-waterDepth`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#bae6fd" />
            <stop offset="15%" stopColor={waterSolid} />
            <stop offset="65%" stopColor="#0284c7" />
            <stop offset="100%" stopColor="#0369a1" />
          </linearGradient>

          {/* Secondary back wave gradient for 3D fluid illusion */}
          <linearGradient id={`${uid}-waveBackGrad`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.6" />
            <stop offset="100%" stopColor={waterSolid} stopOpacity="0.3" />
          </linearGradient>
          {waterPaint.defs}

          {/* Strict Clip Path confining all liquid strictly inside the tank window */}
          <clipPath id={`${uid}-liquidWindowClip`}>
            <rect x={windowX} y={windowY} width={windowWidth} height={windowHeight} rx="12" />
          </clipPath>

          {/* Clip path for the tank body silhouette */}
          <clipPath id={`${uid}-tankSilhouetteClip`}>
            <path d="M36 65 C36 40, 75 22, 140 22 C205 22, 244 40, 244 65 L244 320 C244 330, 215 338, 140 338 C65 338, 36 330, 36 320 Z" />
          </clipPath>
        </defs>

        <style>
          {`
            @keyframes ${uid}-tankWaveMoveFront {
              0% { transform: translateX(0); }
              100% { transform: translateX(-80px); }
            }
            @keyframes ${uid}-tankWaveMoveBack {
              0% { transform: translateX(-80px); }
              100% { transform: translateX(0); }
            }
            @keyframes ${uid}-alarmFlash {
              0%, 100% { opacity: 1; filter: drop-shadow(0 0 10px #ef4444); }
              50% { opacity: 0.2; filter: none; }
            }
            .${uid}-wave-front {
              animation: ${uid}-tankWaveMoveFront 2.4s linear infinite;
            }
            .${uid}-wave-back {
              animation: ${uid}-tankWaveMoveBack 3.2s linear infinite;
            }
            .${uid}-alarm-beacon {
              animation: ${uid}-alarmFlash ${blinkPeriodMs}ms ease-in-out infinite;
            }
            .${uid}-liquid-transition {
              transition: y ${transitionDurationMs}ms cubic-bezier(0.4, 0, 0.2, 1),
                          height ${transitionDurationMs}ms cubic-bezier(0.4, 0, 0.2, 1);
            }
            @media (prefers-reduced-motion: reduce) {
              .${uid}-wave-front, .${uid}-wave-back, .${uid}-alarm-beacon, .${uid}-liquid-transition {
                animation: none !important;
                transition: none !important;
              }
            }
          `}
        </style>

        {/* 1. GROUND SHADOW */}
        <use href={`#${uid}-groundShadow`} />

        {/* 2. SKIRT BASE / FOUNDATION LEGS */}
        <g id="tank-skirt">
          {/* Bottom support rim */}
          <path
            d="M32 316 L248 316 L244 340 L36 340 Z"
            fill={`url(#${uid}-skirtGrad)`}
            stroke="#1e293b"
            strokeWidth="1.5"
          />
          {/* Base bottom anchor flange */}
          <rect x="28" y="338" width="224" height="6" rx="2" fill="#1e293b" />
          {/* Foundation anchor bolts */}
          <g fill="#cbd5e1" stroke="#0f172a" strokeWidth="1">
            <circle cx="48" cy="328" r="3" />
            <circle cx="94" cy="328" r="3" />
            <circle cx="186" cy="328" r="3" />
            <circle cx="232" cy="328" r="3" />
          </g>
        </g>

        {/* 3. TANK MAIN CYLINDER (STAINLESS STEEL BODY) */}
        <g id="tank-cylinder" clipPath={`url(#${uid}-tankSilhouetteClip)`}>
          {/* Full metal body background */}
          <rect x="32" y="20" width="216" height="320" fill={`url(#${uid}-stainlessCylinder)`} />

          {/* Welded reinforcement rings (Stiffening ribs) */}
          <line x1="36" y1="120" x2="244" y2="120" stroke="#475569" strokeWidth="1.5" strokeOpacity="0.4" />
          <line x1="36" y1="121" x2="244" y2="121" stroke="#ffffff" strokeWidth="1" strokeOpacity="0.5" />

          <line x1="36" y1="210" x2="244" y2="210" stroke="#475569" strokeWidth="1.5" strokeOpacity="0.4" />
          <line x1="36" y1="211" x2="244" y2="211" stroke="#ffffff" strokeWidth="1" strokeOpacity="0.5" />

          <line x1="36" y1="290" x2="244" y2="290" stroke="#475569" strokeWidth="1.5" strokeOpacity="0.4" />
          <line x1="36" y1="291" x2="244" y2="291" stroke="#ffffff" strokeWidth="1" strokeOpacity="0.5" />

          {/* Strong vertical specular sheen bar */}
          <rect x="175" y="20" width="22" height="320" fill="#ffffff" fillOpacity="0.3" filter="blur(2px)" />
        </g>

        {/* Tank Body Perimeter Outline */}
        <path
          d="M36 65 C36 40, 75 22, 140 22 C205 22, 244 40, 244 65 L244 320 C244 330, 215 338, 140 338 C65 338, 36 330, 36 320 Z"
          fill="none"
          stroke="#334155"
          strokeWidth="2"
        />

        {/* 4. DOMED TOP HEAD & MANHOLE / VENT */}
        <g id="tank-dome-cover">
          {/* Dome top 3D surface */}
          <path
            d="M36 65 C36 36, 76 18, 140 18 C204 18, 244 36, 244 65 C244 76, 204 84, 140 84 C76 84, 36 76, 36 65 Z"
            fill={`url(#${uid}-domedGrad)`}
            stroke="#475569"
            strokeWidth="1.5"
          />

          {/* Center Manhole / Flanged Vent */}
          <ellipse cx="140" cy="22" rx="18" ry="6" fill="#cbd5e1" stroke="#334155" strokeWidth="1.5" />
          <rect x="136" y="10" width="8" height="12" fill="#94a3b8" stroke="#334155" strokeWidth="1" />
          <rect x="133" y="8" width="14" height="4" rx="1" fill="#e2e8f0" stroke="#334155" strokeWidth="1" />
        </g>

        {/* 5. SIGHT GLASS CUTAWAY WINDOW (VÙNG NHÌN THẤY NƯỚC BÊN TRONG) */}
        <g id="sight-window">
          {/* Outer recess frame */}
          <rect
            x={windowX - 3}
            y={windowY - 3}
            width={windowWidth + 6}
            height={windowHeight + 6}
            rx="14"
            fill="#334155"
            stroke="#1e293b"
            strokeWidth="1.5"
          />

          {/* Inner back-wall background (empty tank interior) */}
          <rect x={windowX} y={windowY} width={windowWidth} height={windowHeight} rx="12" fill="#e2e8f0" />

          {/* Tank internal rear shadow (creates depth behind liquid) */}
          <rect
            x={windowX}
            y={windowY}
            width={windowWidth}
            height={windowHeight}
            rx="12"
            fill={`url(#${uid}-windowFrame)`}
          />

          {/* 6. LIQUID WATER FILL (MỰC NƯỚC DÂNG HẠ CHUYỂN TIẾP MƯỢT MÀ) */}
          <g clipPath={`url(#${uid}-liquidWindowClip)`}>
            {clampedLevel > 0 && (
              <g>
                {/* Main liquid body rectangle */}
                <rect
                  x={windowX - 10}
                  y={liquidY}
                  width={windowWidth + 20}
                  height={fillHeight + 20}
                  fill={isGradientWater ? waterPaint.paint : `url(#${uid}-waterDepth)`}
                  className={`${uid}-liquid-transition`}
                />

                {/* SÓNG NƯỚC NHẸ (GENTLE WAVES - CSS ANIMATED, KHÔNG TRÀN RA NGOÀI) */}
                {waveEnabled && (
                  <g className={`${uid}-liquid-transition`} style={{ transform: `translateY(${liquidY}px)` }}>
                    {/* Back subtle wave layer */}
                    <g className={`${uid}-wave-back`} opacity="0.6">
                      <path
                        d="M-40 0 C-20 -4, 0 4, 20 0 C40 -4, 60 4, 80 0 C100 -4, 120 4, 140 0 C160 -4, 180 4, 200 0 C220 -4, 240 4, 260 0 C280 -4, 300 4, 320 0 L320 12 L-40 12 Z"
                        fill={`url(#${uid}-waveBackGrad)`}
                      />
                    </g>
                    {/* Front crisp wave layer */}
                    <g className={`${uid}-wave-front`}>
                      <path
                        d="M-40 0 C-20 4, 0 -4, 20 0 C40 4, 60 -4, 80 0 C100 4, 120 -4, 140 0 C160 4, 180 -4, 200 0 C220 4, 240 -4, 260 0 C280 4, 300 -4, 320 0 L320 10 L-40 10 Z"
                        fill="#ffffff"
                        fillOpacity="0.45"
                      />
                    </g>
                  </g>
                )}
              </g>
            )}

            {/* Glass reflection gloss on window surface */}
            <path
              d={`M${windowX + 4} ${windowY + 4} L${windowX + 38} ${windowY + 4} L${windowX + 8} ${windowY + windowHeight - 8} L${windowX + 4} ${windowY + windowHeight - 8} Z`}
              fill="#ffffff"
              fillOpacity="0.25"
            />
          </g>

          {/* Window Glass Beveled Border */}
          <rect
            x={windowX}
            y={windowY}
            width={windowWidth}
            height={windowHeight}
            rx="12"
            fill="none"
            stroke="#94a3b8"
            strokeWidth="1.5"
            strokeOpacity="0.7"
          />
        </g>

        {/* 7. GRADUATED LEVEL SCALE (THƯỚC ĐO MỨC NƯỚC 0 - 100%) */}
        {showScale && (
          <g id="tank-scale" fontFamily="monospace" fontSize="9" fontWeight="600" fill="var(--hmi-text-muted)">
            {/* 100% */}
            <line
              x1={windowX - 12}
              y1={windowY + 12}
              x2={windowX - 4}
              y2={windowY + 12}
              stroke="#475569"
              strokeWidth="1.5"
            />
            <text x={windowX - 16} y={windowY + 15} textAnchor="end">
              100
            </text>

            {/* 75% */}
            <line
              x1={windowX - 10}
              y1={windowY + 68}
              x2={windowX - 4}
              y2={windowY + 68}
              stroke="#475569"
              strokeWidth="1.2"
            />
            <text x={windowX - 16} y={windowY + 71} textAnchor="end">
              75
            </text>

            {/* 50% */}
            <line
              x1={windowX - 12}
              y1={windowY + 124}
              x2={windowX - 4}
              y2={windowY + 124}
              stroke="#475569"
              strokeWidth="1.5"
            />
            <text x={windowX - 16} y={windowY + 127} textAnchor="end">
              50
            </text>

            {/* 25% */}
            <line
              x1={windowX - 10}
              y1={windowY + 180}
              x2={windowX - 4}
              y2={windowY + 180}
              stroke="#475569"
              strokeWidth="1.2"
            />
            <text x={windowX - 16} y={windowY + 183} textAnchor="end">
              25
            </text>

            {/* 0% */}
            <line
              x1={windowX - 12}
              y1={windowY + windowHeight - 8}
              x2={windowX - 4}
              y2={windowY + windowHeight - 8}
              stroke="#475569"
              strokeWidth="1.5"
            />
            <text x={windowX - 16} y={windowY + windowHeight - 5} textAnchor="end">
              0
            </text>

            {/* Minor scale ticks */}
            {[0.125, 0.375, 0.625, 0.875].map((pct, i) => (
              <line
                key={i}
                x1={windowX - 8}
                y1={windowY + windowHeight - 8 - pct * (windowHeight - 20)}
                x2={windowX - 4}
                y2={windowY + windowHeight - 8 - pct * (windowHeight - 20)}
                stroke="#94a3b8"
                strokeWidth="1"
              />
            ))}
          </g>
        )}

        {/* 8. INSTRUMENTATION DISPLAY BADGE ON TANK (LT-201 & VALUE %) */}
        <g id="instrument-display" transform="translate(140, 114)">
          {/* Instrument Tag Plate */}
          <rect
            x="-38"
            y="-22"
            width="76"
            height="18"
            rx="4"
            fill="#0f172a"
            fillOpacity="0.8"
            stroke="#64748b"
            strokeWidth="1"
          />
          <text x="0" y="-9" fill="#94a3b8" fontSize="10" fontWeight="700" textAnchor="middle" fontFamily="monospace">
            {tagCode}
          </text>

          {/* Digital Readout Screen */}
          <rect x="-44" y="0" width="88" height="26" rx="5" fill="#020617" stroke="#38bdf8" strokeWidth="1.5" />
          <text x="0" y="19" fill="#38bdf8" fontSize="16" fontWeight="800" textAnchor="middle" fontFamily="monospace">
            {valueText ?? Math.round(clampedLevel)}{' '}
            <tspan fontSize="11" fill="#94a3b8">
              {unit}
            </tspan>
          </text>
        </g>

        {/* 9. TANK LABEL (BỒN NƯỚC SẠCH) */}
        <text
          x="140"
          y="62"
          fill="var(--hmi-text-secondary)"
          fontSize="13"
          fontWeight="800"
          textAnchor="middle"
          letterSpacing="0.08em"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          {label}
        </text>

        {/* 10. HIGH ALARM WARNING BEACON (CHỚP CẢNH BÁO MỨC CAO) */}
        {alarmActive && (
          <g id="tank-alarm" className={`${uid}-alarm-beacon`}>
            {/* Red Halo Glow */}
            <circle cx="140" cy="10" r="14" fill="#ef4444" fillOpacity="0.45" />
            <circle cx="140" cy="10" r="9" fill="#dc2626" />
            {/* Warning triangle */}
            <path d="M140 -2 L150 16 L130 16 Z" fill="#b91c1c" stroke="#fee2e2" strokeWidth="1" />
            <line x1="140" y1="4" x2="140" y2="10" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="140" cy="13" r="0.8" fill="#fff" />
          </g>
        )}
      </svg>
    </div>
  )
}
