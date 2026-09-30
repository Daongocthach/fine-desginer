import { useTranslation } from 'react-i18next'
import type { AlignmentGuide, DistanceGuide } from '../utils/smart-guides'

interface SmartGuidesOverlayProps {
  canvasWidth: number
  canvasHeight: number
  alignmentGuides: AlignmentGuide[]
  distanceGuides: DistanceGuide[]
}

export default function SmartGuidesOverlay({
  canvasWidth,
  canvasHeight,
  alignmentGuides,
  distanceGuides,
}: SmartGuidesOverlayProps) {
  const { t } = useTranslation()
  if (alignmentGuides.length === 0 && distanceGuides.length === 0) {
    return null
  }

  return (
    <div
      className="pointer-events-none absolute inset-0 z-[99999]"
      style={{ width: canvasWidth, height: canvasHeight }}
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
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded bg-rose-500/90 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-white shadow-sm"
          >
            {guide.type === 'vertical' ? t('designer.canvas.guideCenterX') : t('designer.canvas.guideCenterY')}
          </div>
        ))}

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
            className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 select-none whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none shadow-md ${
              guide.isEqual
                ? 'border border-fuchsia-300 bg-fuchsia-600 text-white ring-1 ring-fuchsia-400/50'
                : 'border border-rose-300/40 bg-rose-500 text-white'
            }`}
          >
            {value}
          </div>
        )
      })}
    </div>
  )
}
