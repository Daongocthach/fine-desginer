import { useId } from 'react'
import { useSvgPaint } from '@/common/utils/color-paint.utils'
import type { MotorPumpProps } from '../../types/scada-components.types'
import { cn } from '@/utils/cn'

export function MotorPump({
  status,
  bodyColor,
  animationEnabled = true,
  rotationDurationMs = 800,
  blinkEnabled = true,
  blinkPeriodMs = 600,
  label,
  speedRpm,
  currentA,
  pressureBar,
  showBadges = true,
  className,
  style,
  fit = false,
  id: customId,
}: MotorPumpProps) {
  const reactId = useId()
  const uid = (customId || reactId).replace(/[:]/g, '_')

  // Status-driven color defaults if bodyColor is not explicitly passed
  const resolvedBodyColor =
    bodyColor ||
    (status === 'running' ? '#16a34a' : status === 'stopped' ? '#64748b' : status === 'fault' ? '#ef4444' : '#94a3b8')
  const bodyPaint = useSvgPaint(resolvedBodyColor, `${uid}-body`)

  const isRunning = status === 'running'
  const isFault = status === 'fault'
  const isUnknown = status === 'unknown'
  const shouldAnimate = isRunning && animationEnabled

  // Status label & badge colors
  const statusBadge =
    status === 'running'
      ? { text: 'RUNNING', bg: 'bg-hmi-ok text-hmi-surface' }
      : status === 'stopped'
        ? { text: 'STOPPED', bg: 'bg-hmi-text-secondary text-hmi-border-subtle' }
        : status === 'fault'
          ? { text: 'FAULT', bg: 'bg-hmi-bad text-hmi-surface animate-pulse' }
          : { text: 'NO COMM', bg: 'bg-hmi-warn text-hmi-surface' }

  return (
    <div className={cn('relative inline-flex flex-col items-center select-none', className)} style={style}>
      {/* 3D Pseudo-Realistic Vector SVG */}
      <svg
        viewBox="0 0 360 210"
        className={fit ? 'h-full w-full drop-shadow-md' : 'h-auto w-full max-w-full drop-shadow-md'}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={`${label || 'Motor Pump'} - ${status}`}
      >
        <defs>
          {/* Base plate shadow */}
          <radialGradient id={`${uid}-groundShadow`} cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
            <stop offset="0%" stopColor="#0f172a" stopOpacity="0.45" />
            <stop offset="70%" stopColor="#0f172a" stopOpacity="0.15" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </radialGradient>

          {/* Cast iron skid base gradient */}
          <linearGradient id={`${uid}-skidGrad`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="40%" stopColor="#334155" />
            <stop offset="80%" stopColor="#1e293b" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>

          {/* Metallic highlight overlay for cylindrical body (works on any bodyColor) */}
          <linearGradient id={`${uid}-cylinderCyl`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#000" stopOpacity="0.45" />
            <stop offset="18%" stopColor="#fff" stopOpacity="0.38" />
            <stop offset="45%" stopColor="#fff" stopOpacity="0.08" />
            <stop offset="75%" stopColor="#000" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#000" stopOpacity="0.65" />
          </linearGradient>

          {/* Cooling fin depth gradient */}
          <linearGradient id={`${uid}-finGrad`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.3" />
            <stop offset="50%" stopColor="#000000" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.1" />
          </linearGradient>

          {/* Terminal box 3D gradient */}
          <linearGradient id={`${uid}-terminalGrad`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.25" />
            <stop offset="50%" stopColor="#000000" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.5" />
          </linearGradient>

          {/* Stainless / Cast iron pump volute casing */}
          <linearGradient id={`${uid}-pumpVolute`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#e2e8f0" />
            <stop offset="25%" stopColor="#cbd5e1" />
            <stop offset="60%" stopColor="#64748b" />
            <stop offset="90%" stopColor="#334155" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>

          {/* Flange rim gradient */}
          <linearGradient id={`${uid}-flangeGrad`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#94a3b8" />
            <stop offset="30%" stopColor="#e2e8f0" />
            <stop offset="70%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>

          {/* Rotating shaft steel texture */}
          <linearGradient id={`${uid}-shaftGrad`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="35%" stopColor="#f8fafc" />
            <stop offset="65%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>

          {/* Rear fan cowl grille gradient */}
          <linearGradient id={`${uid}-cowlGrad`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#334155" />
            <stop offset="20%" stopColor="#94a3b8" />
            <stop offset="60%" stopColor="#475569" />
            <stop offset="100%" stopColor="#0f172a" />
          </linearGradient>

          {/* Coupling inspection window clip */}
          <clipPath id={`${uid}-couplingClip`}>
            <rect x="142" y="85" width="28" height="42" rx="4" />
          </clipPath>

          {/* Rear fan cowl clip */}
          <clipPath id={`${uid}-fanClip`}>
            <circle cx="316" cy="106" r="24" />
          </clipPath>
          {bodyPaint.defs}
        </defs>

        <style>
          {`
            @keyframes ${uid}-spinShaft {
              0% { transform: rotate(0deg); }
              100% { transform: rotate(360deg); }
            }
            @keyframes ${uid}-flowCoupling {
              0% { stroke-dashoffset: 0; }
              100% { stroke-dashoffset: -24; }
            }
            @keyframes ${uid}-faultFlash {
              0%, 100% { opacity: 1; }
              50% { opacity: 0.2; }
            }
            .${uid}-rotating {
              transform-origin: 316px 106px;
              animation: ${uid}-spinShaft ${rotationDurationMs}ms linear infinite;
            }
            .${uid}-coupling-stream {
              animation: ${uid}-flowCoupling ${Math.max(200, rotationDurationMs / 2)}ms linear infinite;
            }
            .${uid}-fault-beacon {
              animation: ${uid}-faultFlash ${blinkPeriodMs}ms ease-in-out infinite;
            }
            @media (prefers-reduced-motion: reduce) {
              .${uid}-rotating, .${uid}-coupling-stream, .${uid}-fault-beacon {
                animation: none !important;
              }
            }
          `}
        </style>

        {/* 1. GROUND CAST SHADOW */}
        <ellipse cx="180" cy="188" rx="160" ry="14" fill={`url(#${uid}-groundShadow)`} />

        {/* 2. INDUSTRIAL STEEL SKID / MOUNTING BASE */}
        <g id="skid-base">
          {/* Main skid plate */}
          <rect x="42" y="162" width="276" height="18" rx="3" fill={`url(#${uid}-skidGrad)`} />
          {/* Top chamfer edge highlight */}
          <rect x="42" y="162" width="276" height="2" fill="#94a3b8" fillOpacity="0.7" />
          {/* Bottom bevel */}
          <rect x="46" y="180" width="268" height="6" rx="2" fill="#0f172a" />

          {/* Anchor mounting bolts on base plate */}
          <g fill="#cbd5e1" stroke="#334155" strokeWidth="1">
            {/* Left anchor bolts */}
            <circle cx="58" cy="171" r="3.5" />
            <circle cx="58" cy="171" r="1.5" fill="#475569" stroke="none" />
            <circle cx="94" cy="171" r="3.5" />
            <circle cx="94" cy="171" r="1.5" fill="#475569" stroke="none" />
            {/* Right anchor bolts */}
            <circle cx="260" cy="171" r="3.5" />
            <circle cx="260" cy="171" r="1.5" fill="#475569" stroke="none" />
            <circle cx="300" cy="171" r="3.5" />
            <circle cx="300" cy="171" r="1.5" fill="#475569" stroke="none" />
          </g>

          {/* Pump & Motor mounting pedestals / feet */}
          {/* Pump foot */}
          <path d="M84 140 L108 140 L114 162 L78 162 Z" fill="#334155" stroke="#1e293b" strokeWidth="1.5" />
          <circle cx="96" cy="154" r="3" fill="#cbd5e1" />
          {/* Motor feet */}
          <path d="M192 142 L214 142 L218 162 L188 162 Z" fill="#334155" stroke="#1e293b" strokeWidth="1.5" />
          <circle cx="203" cy="154" r="3" fill="#cbd5e1" />
          <path d="M266 142 L288 142 L292 162 L262 162 Z" fill="#334155" stroke="#1e293b" strokeWidth="1.5" />
          <circle cx="277" cy="154" r="3" fill="#cbd5e1" />
        </g>

        {/* 3. CENTRIFUGAL PUMP HEAD (VOLUTE CASING & FLANGES) */}
        <g id="pump-head">
          {/* Suction Nozzle (Left inlet pipe stub & flange) */}
          <rect
            x="20"
            y="88"
            width="46"
            height="36"
            fill={`url(#${uid}-pumpVolute)`}
            stroke="#1e293b"
            strokeWidth="1.5"
          />
          {/* Suction Flange plate */}
          <rect
            x="14"
            y="80"
            width="10"
            height="52"
            rx="2"
            fill={`url(#${uid}-flangeGrad)`}
            stroke="#334155"
            strokeWidth="1.5"
          />
          {/* Flange connection bolts */}
          <g fill="#f1f5f9" stroke="#475569" strokeWidth="1">
            <circle cx="19" cy="88" r="2.5" />
            <circle cx="19" cy="100" r="2.5" />
            <circle cx="19" cy="112" r="2.5" />
            <circle cx="19" cy="124" r="2.5" />
          </g>

          {/* Discharge Nozzle (Vertical outlet neck & flange) */}
          <path
            d="M72 40 L106 40 L102 75 L76 75 Z"
            fill={`url(#${uid}-pumpVolute)`}
            stroke="#1e293b"
            strokeWidth="1.5"
          />
          {/* Discharge Flange rim */}
          <rect
            x="68"
            y="34"
            width="42"
            height="9"
            rx="2"
            fill={`url(#${uid}-flangeGrad)`}
            stroke="#334155"
            strokeWidth="1.5"
          />
          <circle cx="77" cy="38.5" r="2" fill="#fff" />
          <circle cx="89" cy="38.5" r="2" fill="#fff" />
          <circle cx="101" cy="38.5" r="2" fill="#fff" />

          {/* Main Volute Spiral Casing (Pump Body) */}
          <ellipse cx="94" cy="106" rx="42" ry="46" fill={`url(#${uid}-pumpVolute)`} stroke="#1e293b" strokeWidth="2" />
          {/* Pump cover plate with concentric rib & bolts */}
          <circle cx="94" cy="106" r="30" fill="#475569" stroke="#334155" strokeWidth="1.5" />
          <circle cx="94" cy="106" r="22" fill="#334155" stroke="#1e293b" strokeWidth="1" />
          <circle cx="94" cy="106" r="10" fill={`url(#${uid}-flangeGrad)`} />

          {/* Volute perimeter bolts */}
          <g fill="#cbd5e1" stroke="#1e293b" strokeWidth="0.8">
            <circle cx="94" cy="80" r="2" />
            <circle cx="112" cy="88" r="2" />
            <circle cx="120" cy="106" r="2" />
            <circle cx="112" cy="124" r="2" />
            <circle cx="94" cy="132" r="2" />
            <circle cx="76" cy="124" r="2" />
            <circle cx="68" cy="106" r="2" />
            <circle cx="76" cy="88" r="2" />
          </g>
        </g>

        {/* 4. SHAFT, COUPLING & COUPLING GUARD (VÙNG CHUYỂN ĐỘNG QUAY) */}
        <g id="coupling-section">
          {/* Coupling guard background sleeve */}
          <rect x="136" y="80" width="40" height="52" rx="3" fill="#334155" stroke="#1e293b" strokeWidth="1.5" />

          {/* Inspection Window */}
          <rect x="142" y="85" width="28" height="42" rx="4" fill="#090d16" stroke="#1e293b" strokeWidth="1.5" />

          {/* Inside the inspection window: Visible Shaft & Flexible Coupling */}
          <g clipPath={`url(#${uid}-couplingClip)`}>
            {/* Shaft background */}
            <rect x="142" y="96" width="28" height="20" fill={`url(#${uid}-shaftGrad)`} />
            {/* Coupling center disc hub */}
            <rect x="150" y="88" width="12" height="36" rx="2" fill="#cbd5e1" stroke="#475569" strokeWidth="1" />

            {/* Rotating stripes / keyway animation on shaft */}
            {shouldAnimate ? (
              <g className={`${uid}-coupling-stream`}>
                <line x1="144" y1="96" x2="168" y2="96" stroke="#0f172a" strokeWidth="3" strokeDasharray="6 6" />
                <line x1="144" y1="106" x2="168" y2="106" stroke="#0f172a" strokeWidth="3" strokeDasharray="6 6" />
                <line x1="144" y1="116" x2="168" y2="116" stroke="#0f172a" strokeWidth="3" strokeDasharray="6 6" />
              </g>
            ) : (
              <g opacity="0.6">
                <line x1="144" y1="106" x2="168" y2="106" stroke="#0f172a" strokeWidth="2.5" strokeDasharray="6 6" />
              </g>
            )}

            {/* Coupling guard safety mesh grid lines */}
            <line x1="147" y1="85" x2="147" y2="127" stroke="#64748b" strokeWidth="1" opacity="0.5" />
            <line x1="156" y1="85" x2="156" y2="127" stroke="#64748b" strokeWidth="1" opacity="0.5" />
            <line x1="165" y1="85" x2="165" y2="127" stroke="#64748b" strokeWidth="1" opacity="0.5" />
          </g>

          {/* Shaft Guard metallic frame highlights */}
          <rect x="142" y="85" width="28" height="42" rx="4" fill="none" stroke="#64748b" strokeWidth="1" />
        </g>

        {/* 5. MOTOR STATOR (THÂN ĐỘNG CƠ CÔNG NGHIỆP CÓ GÂN TẢN NHIỆT 3D) */}
        <g id="motor-stator">
          {/* Motor Drive-End Shield (Flange connecting to coupling) */}
          <rect x="176" y="68" width="12" height="76" rx="2" fill="#334155" stroke="#1e293b" strokeWidth="1.5" />

          {/* Main Stator Body Base Color (Uses resolvedBodyColor) */}
          <rect
            x="186"
            y="65"
            width="114"
            height="82"
            rx="5"
            fill={bodyPaint.paint}
            stroke="#1e293b"
            strokeWidth="1.5"
          />

          {/* 3D Cylindrical Light & Shadow Shading Overlay */}
          <rect x="186" y="65" width="114" height="82" rx="5" fill={`url(#${uid}-cylinderCyl)`} />

          {/* Horizontal Cooling Fins (Gân tản nhiệt kim loại dập nổi dọc thân) */}
          <g>
            {[72, 80, 88, 96, 104, 112, 120, 128, 136].map((finY, i) => (
              <g key={i}>
                {/* Fin shadow underneath */}
                <rect x="187" y={finY + 2} width="112" height="2.5" fill="#000000" fillOpacity="0.4" />
                {/* Fin body */}
                <rect x="187" y={finY} width="112" height="3" rx="0.5" fill={bodyPaint.paint} />
                {/* Fin top ridge highlight */}
                <rect x="187" y={finY} width="112" height="1" fill="#ffffff" fillOpacity="0.45" />
              </g>
            ))}
          </g>

          {/* Stator specular highlight bar */}
          <rect x="187" y="76" width="112" height="6" fill="#ffffff" fillOpacity="0.22" filter="blur(1px)" />

          {/* Motor Terminal Box (Hộp đấu dây điện phía trên) */}
          <g id="terminal-box">
            {/* Box base */}
            <path d="M214 42 L266 42 L270 66 L210 66 Z" fill={bodyPaint.paint} stroke="#1e293b" strokeWidth="1.5" />
            {/* Box shading overlay */}
            <path d="M214 42 L266 42 L270 66 L210 66 Z" fill={`url(#${uid}-terminalGrad)`} />
            {/* Terminal box cover lid */}
            <rect x="210" y="38" width="60" height="7" rx="2" fill="#334155" stroke="#1e293b" strokeWidth="1" />
            <rect x="212" y="39" width="56" height="2" fill="#94a3b8" fillOpacity="0.6" />
            {/* Lid screws */}
            <circle cx="216" cy="41.5" r="1.5" fill="#e2e8f0" />
            <circle cx="264" cy="41.5" r="1.5" fill="#e2e8f0" />
            {/* Cable Gland (Ốc siết cổ cáp điện) */}
            <rect x="270" y="48" width="8" height="10" rx="1" fill="#94a3b8" stroke="#334155" strokeWidth="1" />
            <rect x="278" y="50" width="4" height="6" fill="#475569" />
          </g>

          {/* 6. REAR FAN COWL & COOLING FAN (CHỤP QUẠT GIÓ SAU ĐUÔI) */}
          <g id="rear-fan-cowl">
            {/* Fan cowl curved housing */}
            <path
              d="M300 68 C318 70, 326 84, 326 106 C326 128, 318 142, 300 144 Z"
              fill={`url(#${uid}-cowlGrad)`}
              stroke="#1e293b"
              strokeWidth="1.5"
            />
            {/* Fan cowl rim highlight */}
            <path
              d="M300 68 C316 71, 324 85, 324 106 C324 127, 316 141, 300 144"
              stroke="#94a3b8"
              strokeWidth="1.5"
              strokeOpacity="0.5"
              fill="none"
            />

            {/* Rear fan ventilation slots with spinning internal fan */}
            <g clipPath={`url(#${uid}-fanClip)`}>
              {/* Internal fan blade animation */}
              <g className={shouldAnimate ? `${uid}-rotating` : undefined}>
                <circle cx="316" cy="106" r="22" fill="#0f172a" />
                {/* 4 Fan blades */}
                <path d="M316 106 L310 88 A22 22 0 0 1 324 88 Z" fill="#94a3b8" />
                <path d="M316 106 L334 100 A22 22 0 0 1 334 114 Z" fill="#94a3b8" />
                <path d="M316 106 L322 124 A22 22 0 0 1 308 124 Z" fill="#94a3b8" />
                <path d="M316 106 L298 112 A22 22 0 0 1 298 98 Z" fill="#94a3b8" />
                <circle cx="316" cy="106" r="5" fill="#475569" />
              </g>

              {/* Protective grille slots (fixed in place over spinning fan) */}
              <g stroke="#334155" strokeWidth="2" opacity="0.85">
                <line x1="306" y1="88" x2="322" y2="88" />
                <line x1="304" y1="97" x2="325" y2="97" />
                <line x1="304" y1="106" x2="326" y2="106" />
                <line x1="304" y1="115" x2="325" y2="115" />
                <line x1="306" y1="124" x2="322" y2="124" />
              </g>
            </g>
          </g>
        </g>

        {/* 7. FAULT / ALARM WARNING BEACON (ĐÈN CHỚP CẢNH BÁO LỖI) */}
        {isFault && blinkEnabled && (
          <g id="fault-indicator" className={`${uid}-fault-beacon`}>
            {/* Red Glow halo */}
            <circle cx="240" cy="24" r="14" fill="#ef4444" fillOpacity="0.4" />
            <circle cx="240" cy="24" r="9" fill="#ef4444" />
            <circle cx="240" cy="24" r="5" fill="#fca5a5" />
            {/* Warning triangle banner */}
            <path d="M240 10 L252 30 L228 30 Z" fill="#dc2626" stroke="#fee2e2" strokeWidth="1" />
            <line x1="240" y1="17" x2="240" y2="23" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="240" cy="26" r="0.8" fill="#fff" />
          </g>
        )}

        {/* 8. DISCONNECTED / UNKNOWN OVERLAY MARKER */}
        {isUnknown && (
          <g id="unknown-marker" opacity="0.85">
            <rect x="130" y="24" width="100" height="24" rx="12" fill="#334155" stroke="#94a3b8" strokeWidth="1.5" />
            <text
              x="180"
              y="40"
              fill="#f8fafc"
              fontSize="11"
              fontWeight="700"
              textAnchor="middle"
              fontFamily="monospace"
            >
              DISCONNECTED
            </text>
          </g>
        )}
      </svg>

      {/* EQUIPMENT BADGES & TELEMETRY (Giống giao diện SCADA thực tế trong ảnh) */}
      {showBadges && (
        <div className="mt-1 flex w-full flex-col gap-1 px-1">
          {/* Header row: Label + Status Badge */}
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-xs tracking-wider text-hmi-text uppercase ">{label || 'BƠM'}</span>
            <span
              className={cn(
                'inline-flex items-center justify-center rounded-sm px-2 py-0.5 font-bold text-3xs tracking-wider uppercase',
                statusBadge.bg,
              )}
            >
              {statusBadge.text}
            </span>
          </div>

          {/* Telemetry data readings (Speed, Current, Pressure) */}
          {(speedRpm !== undefined || currentA !== undefined || pressureBar !== undefined) && (
            <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 rounded-md border border-hmi-border-subtle/80 bg-hmi-surface-muted p-1.5 font-mono text-2xs">
              {speedRpm !== undefined && (
                <>
                  <span className="text-hmi-text-muted">Speed</span>
                  <span className="text-right font-semibold text-hmi-text ">
                    {speedRpm} <span className="text-3xs text-hmi-text-muted">rpm</span>
                  </span>
                </>
              )}
              {currentA !== undefined && (
                <>
                  <span className="text-hmi-text-muted">Dòng điện</span>
                  <span className="text-right font-semibold text-hmi-text ">
                    {currentA} <span className="text-3xs text-hmi-text-muted">A</span>
                  </span>
                </>
              )}
              {pressureBar !== undefined && (
                <>
                  <span className="text-hmi-text-muted">Áp suất ra</span>
                  <span className="text-right font-semibold text-hmi-text ">
                    {pressureBar} <span className="text-3xs text-hmi-text-muted">bar</span>
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
