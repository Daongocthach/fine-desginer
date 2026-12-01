import type { CSSProperties, ReactNode } from 'react'
import { paintFallbackColor, useSvgPaint } from '@/common/utils/color-paint.utils'
import type { ScadaAnimationSettings } from '../utils/scada-animation.utils'

interface ScadaAnimationLayerProps {
  /** Size of the drawing (viewBox units), so the effects sit on the same spot as the image. */
  viewWidth: number
  viewHeight: number
  /** The drawing is stretched over the frame instead of keeping its proportions. */
  fill: boolean
  settings: ScadaAnimationSettings
  /** Off: the symbol is drawn as is. */
  running: boolean
  children: ReactNode
}

/**
 * Animation over a SCADA symbol: a rotating impeller, rising bubbles or moving chevrons drawn
 * in the drawing's coordinates (SVG, no timer), or a glow / shake of the whole symbol (CSS).
 */
export function ScadaAnimationLayer({
  viewWidth,
  viewHeight,
  fill,
  settings,
  running,
  children,
}: ScadaAnimationLayerProps) {
  const { effect, speed, color } = settings
  const animPaint = useSvgPaint(color, 'scada-anim')
  if (!running) return <>{children}</>
  const whole = effect === 'pulse' || effect === 'vibrate'
  const style = whole
    ? ({
        '--hmi-anim-color': paintFallbackColor(color),
        '--hmi-anim-period': `${round((effect === 'pulse' ? 1.6 : 0.18) / speed)}s`,
        '--hmi-anim-glow': `${Math.max(4, Math.round(Math.min(viewWidth, viewHeight) / 40))}px`,
      } as CSSProperties)
    : undefined
  const paintedSettings: ScadaAnimationSettings = { ...settings, color: animPaint.paint }
  return (
    <div
      className={`relative h-full w-full ${effect === 'pulse' ? 'hmi-anim-pulse' : effect === 'vibrate' ? 'hmi-anim-vibrate' : ''}`}
      style={style}
      data-scada-animation={effect}
    >
      {children}
      {!whole && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${viewWidth} ${viewHeight}`}
          preserveAspectRatio={fill ? 'none' : 'xMidYMid meet'}
        >
          {animPaint.defs && <defs>{animPaint.defs}</defs>}
          <AreaEffect settings={paintedSettings} viewWidth={viewWidth} viewHeight={viewHeight} />
        </svg>
      )}
    </div>
  )
}

function AreaEffect({
  settings,
  viewWidth,
  viewHeight,
}: {
  settings: ScadaAnimationSettings
  viewWidth: number
  viewHeight: number
}) {
  const cx = (settings.x / 100) * viewWidth
  const cy = (settings.y / 100) * viewHeight
  const width = (settings.width / 100) * viewWidth
  const height = (settings.height / 100) * viewHeight
  if (settings.effect === 'spin') return <Impeller cx={cx} cy={cy} radius={width / 2} settings={settings} />
  const box = { left: cx - width / 2, top: cy - height / 2, width, height }
  if (settings.effect === 'bubbles') return <Bubbles box={box} settings={settings} />
  return <Chevrons box={box} settings={settings} up={settings.effect === 'fill'} />
}

/** Six curved blades turning around the center. */
function Impeller({
  cx,
  cy,
  radius,
  settings,
}: {
  cx: number
  cy: number
  radius: number
  settings: ScadaAnimationSettings
}) {
  const r = Math.max(1, radius)
  const blade = `M 0 ${round(-r * 0.18)} C ${round(r * 0.35)} ${round(-r * 0.3)} ${round(r * 0.75)} ${round(-r * 0.45)} ${round(r * 0.92)} ${round(-r * 0.12)} C ${round(r * 0.62)} ${round(-r * 0.12)} ${round(r * 0.3)} ${round(-r * 0.02)} 0 ${round(r * 0.18)} Z`
  return (
    <g transform={`translate(${round(cx)} ${round(cy)})`}>
      {settings.disk && <circle r={round(r)} fill={settings.disk} />}
      <g>
        <animateTransform
          attributeName="transform"
          type="rotate"
          from="0"
          to="360"
          dur={`${round(1.2 / settings.speed)}s`}
          repeatCount="indefinite"
        />
        {[0, 60, 120, 180, 240, 300].map((angle) => (
          <path key={angle} d={blade} fill={settings.color} transform={`rotate(${angle})`} />
        ))}
        <circle r={round(r * 0.22)} fill={settings.color} />
        <circle r={round(r * 0.09)} fill={settings.disk ?? '#ffffff'} />
      </g>
    </g>
  )
}

interface Box {
  left: number
  top: number
  width: number
  height: number
}

/** Bubbles of different sizes rising through the area and fading at the top. */
function Bubbles({ box, settings }: { box: Box; settings: ScadaAnimationSettings }) {
  const count = 7
  const base = Math.max(1.5, Math.min(box.width, box.height) * 0.05)
  const duration = 2.6 / settings.speed
  return (
    <g>
      {Array.from({ length: count }, (_, index) => {
        const column = ((index * 37) % 100) / 100
        const x = box.left + box.width * (0.08 + column * 0.84)
        const radius = base * (0.6 + ((index * 3) % 5) * 0.2)
        const begin = `${round(-(duration * index) / count)}s`
        const bottom = box.top + box.height - radius
        const top = box.top + radius
        return (
          <circle
            key={index}
            cx={round(x)}
            cy={round(bottom)}
            r={round(radius)}
            fill={settings.color}
            fillOpacity={0.55}
            stroke="#ffffff"
            strokeOpacity={0.8}
            strokeWidth={round(Math.max(0.5, radius * 0.25))}
          >
            <animate
              attributeName="cy"
              values={`${round(bottom)};${round(top)}`}
              dur={`${round(duration)}s`}
              begin={begin}
              repeatCount="indefinite"
            />
            <animate
              attributeName="opacity"
              values="0;1;1;0"
              keyTimes="0;0.15;0.8;1"
              dur={`${round(duration)}s`}
              begin={begin}
              repeatCount="indefinite"
            />
          </circle>
        )
      })}
    </g>
  )
}

/** Three chevrons moving up (filling) or down (draining) through the area. */
function Chevrons({ box, settings, up }: { box: Box; settings: ScadaAnimationSettings; up: boolean }) {
  const count = 3
  const size = Math.min(box.width * 0.5, box.height / 4)
  const half = size / 2
  const duration = 1.8 / settings.speed
  const cx = box.left + box.width / 2
  const start = up ? box.top + box.height - half : box.top + half
  const end = up ? box.top + half : box.top + box.height - half
  const tip = up ? -half * 0.6 : half * 0.6
  const d = `M ${round(-half)} ${round(-tip)} L 0 ${round(tip)} L ${round(half)} ${round(-tip)}`
  return (
    <g>
      {Array.from({ length: count }, (_, index) => {
        const begin = `${round(-(duration * index) / count)}s`
        return (
          <g key={index}>
            <animateTransform
              attributeName="transform"
              type="translate"
              values={`${round(cx)} ${round(start)};${round(cx)} ${round(end)}`}
              dur={`${round(duration)}s`}
              begin={begin}
              repeatCount="indefinite"
            />
            <path
              d={d}
              fill="none"
              stroke={settings.color}
              strokeWidth={round(Math.max(1, size * 0.18))}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <animate
                attributeName="opacity"
                values="0;1;1;0"
                keyTimes="0;0.2;0.75;1"
                dur={`${round(duration)}s`}
                begin={begin}
                repeatCount="indefinite"
              />
            </path>
          </g>
        )
      })}
    </g>
  )
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}
