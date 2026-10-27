import { useTranslation } from 'react-i18next'
import { CANVAS_SMART_GUIDES_Z_INDEX } from '../constants'
import type { AlignmentGuide, DistanceGuide, RotationGuide } from '../utils/smart-guides.utils'

export interface ActiveRotationGuideState {
  guide: RotationGuide
  cx: number
  cy: number
  radius: number
}

interface SmartGuidesOverlayProps {
  canvasWidth: number
  canvasHeight: number
  alignmentGuides: AlignmentGuide[]
  distanceGuides: DistanceGuide[]
  activeRotationGuide?: ActiveRotationGuideState | null
}

export function SmartGuidesOverlay({
  canvasWidth,
  canvasHeight,
  alignmentGuides,
  distanceGuides,
  activeRotationGuide,
}: SmartGuidesOverlayProps) {
  const { t } = useTranslation()
  if (alignmentGuides.length === 0 && distanceGuides.length === 0 && !activeRotationGuide) {
    return null
  }

  return (
    <div
      className="pointer-events-none absolute inset-0"
      style={{ width: canvasWidth, height: canvasHeight, zIndex: CANVAS_SMART_GUIDES_Z_INDEX }}
      aria-hidden="true"
    >
      {/* SVG Layer for crisp guide lines and tick marks */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        width={canvasWidth}
        height={canvasHeight}
      >
        {/* Alignment Lines */}
        {alignmentGuides.map((guide) => {
          if (guide.type === 'vertical') {
            return (
              <line
                key={guide.id}
                x1={guide.coordinate}
                y1={guide.start}
                x2={guide.coordinate}
                y2={guide.end}
                stroke="#f43f5e"
                strokeWidth={1}
                strokeDasharray={guide.isCanvas ? '4 3' : undefined}
                className="opacity-95 drop-shadow-[0_0_1px_rgba(244,63,94,0.6)]"
              />
            )
          }

          return (
            <line
              key={guide.id}
              x1={guide.start}
              y1={guide.coordinate}
              x2={guide.end}
              y2={guide.coordinate}
              stroke="#f43f5e"
              strokeWidth={1}
              strokeDasharray={guide.isCanvas ? '4 3' : undefined}
              className="opacity-95 drop-shadow-[0_0_1px_rgba(244,63,94,0.6)]"
            />
          )
        })}

        {/* Distance Lines and End Ticks */}
        {distanceGuides.map((guide) => {
          const isHoriz = guide.axis === 'horizontal'
          const strokeColor = guide.isEqual ? '#d946ef' : '#f43f5e'

          if (isHoriz) {
            return (
              <g key={guide.id} className="opacity-90">
                {/* Main line */}
                <line
                  x1={guide.x1}
                  y1={guide.y1}
                  x2={guide.x2}
                  y2={guide.y2}
                  stroke={strokeColor}
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
                {/* Left tick */}
                <line
                  x1={guide.x1}
                  y1={guide.y1 - 4}
                  x2={guide.x1}
                  y2={guide.y1 + 4}
                  stroke={strokeColor}
                  strokeWidth={1.5}
                />
                {/* Right tick */}
                <line
                  x1={guide.x2}
                  y1={guide.y2 - 4}
                  x2={guide.x2}
                  y2={guide.y2 + 4}
                  stroke={strokeColor}
                  strokeWidth={1.5}
                />
              </g>
            )
          }

          return (
            <g key={guide.id} className="opacity-90">
              {/* Main line */}
              <line
                x1={guide.x1}
                y1={guide.y1}
                x2={guide.x2}
                y2={guide.y2}
                stroke={strokeColor}
                strokeWidth={1}
                strokeDasharray="2 2"
              />
              {/* Top tick */}
              <line
                x1={guide.x1 - 4}
                y1={guide.y1}
                x2={guide.x1 + 4}
                y2={guide.y1}
                stroke={strokeColor}
                strokeWidth={1.5}
              />
              {/* Bottom tick */}
              <line
                x1={guide.x2 - 4}
                y1={guide.y2}
                x2={guide.x2 + 4}
                y2={guide.y2}
                stroke={strokeColor}
                strokeWidth={1.5}
              />
            </g>
          )
        })}

        {/* Active Rotation Guide Lines */}
        {activeRotationGuide &&
          (() => {
            const { cx, cy, radius, guide } = activeRotationGuide
            const isCardinal = guide.kind === 'cardinal'
            const strokeColor = isCardinal ? '#f43f5e' : '#3b82f6'
            const guideRad = ((guide.angle - 90) * Math.PI) / 180
            const lineLen = Math.max(radius + 50, 120)
            const x1 = cx - Math.cos(guideRad) * lineLen
            const y1 = cy - Math.sin(guideRad) * lineLen
            const x2 = cx + Math.cos(guideRad) * lineLen
            const y2 = cy + Math.sin(guideRad) * lineLen

            return (
              <g key="active-rotation-guide" className="opacity-95 drop-shadow-[0_0_2px_rgba(0,0,0,0.3)]">
                {/* Center pivot point indicator */}
                <circle cx={cx} cy={cy} r={3} fill={strokeColor} />
                <circle
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={1}
                  strokeDasharray="3 3"
                  opacity={0.4}
                />
                {/* Alignment guide ray passing through center */}
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={strokeColor} strokeWidth={1.5} strokeDasharray="5 3" />
              </g>
            )
          })()}
      </svg>

      {/* Alignment Center badges */}
      {alignmentGuides
        .filter((g) => g.isCanvas && g.isCenter)
        .map((guide) => (
          <div
            key={`badge-${guide.id}`}
            style={
              guide.type === 'vertical' ? { left: guide.coordinate, top: 12 } : { left: 16, top: guide.coordinate }
            }
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded bg-destructive/90 px-1.5 py-0.5 font-mono text-3xs font-semibold text-destructive-foreground shadow-sm"
          >
            {guide.type === 'vertical' ? t('designer.canvas.guideCenterX') : t('designer.canvas.guideCenterY')}
          </div>
        ))}

      {/* Rotation Angle Badge */}
      {activeRotationGuide &&
        (() => {
          const { cx, cy, radius, guide } = activeRotationGuide
          const isCardinal = guide.kind === 'cardinal'
          const rad = ((guide.angle - 90) * Math.PI) / 180
          const badgeDist = radius + 28
          const badgeX = cx + Math.cos(rad) * badgeDist
          const badgeY = cy + Math.sin(rad) * badgeDist

          return (
            <div
              key="rotation-angle-badge"
              style={{ left: badgeX, top: badgeY }}
              className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 select-none whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-3xs font-bold leading-none shadow-md ${
                isCardinal
                  ? 'border border-destructive/40 bg-destructive text-destructive-foreground ring-1 ring-destructive/50'
                  : 'border border-primary/40 bg-primary text-primary-foreground ring-1 ring-primary/50'
              }`}
            >
              {guide.label ?? `${guide.angle}°`}
            </div>
          )
        })()}

      {/* Distance Numeric Badges */}
      {distanceGuides.map((guide) => {
        const midX = (guide.x1 + guide.x2) / 2
        const midY = (guide.y1 + guide.y2) / 2
        const value = Math.round(guide.distance)
        if (value <= 0) return null

        return (
          <div
            key={`pill-${guide.id}`}
            style={{ left: midX, top: midY }}
            className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 select-none whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-3xs font-bold leading-none shadow-md ${
              guide.isEqual
                ? 'border border-warning/40 bg-warning text-warning-foreground ring-1 ring-warning/50'
                : 'border border-destructive/40 bg-destructive text-destructive-foreground'
            }`}
          >
            {value}
          </div>
        )
      })}
    </div>
  )
}
