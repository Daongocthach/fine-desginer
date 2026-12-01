import { useId, useMemo, type ReactNode } from 'react'
import { useSvgPaint } from '@/common/utils/color-paint.utils'
import type { WidgetConfig } from '../types'
import {
  buildPipeGeometry,
  flowDuration,
  pipeOutline,
  readPipeSettings,
  type PipeGeometry,
  type PipeRun,
  type PipeSettings,
} from '../utils/flex-pipe.utils'

interface FlexPipeViewProps {
  config: WidgetConfig
  width: number
  height: number
  alt: string
  /** Force the flow off (e.g. the bound `flowing` tag has no value at runtime). */
  stopped?: boolean
}

/**
 * A flexible pipe (ICON widget, `iconSet: 'pipe'`) drawn at the size of its frame: the length of
 * every arm follows the frame while the diameter stays fixed, and the liquid can be animated
 * (moving dashes, arrows, bubbles or a light sweep). The same component draws the designer
 * canvas, preview and runtime; the animation is SVG (SMIL), so it needs no timer.
 */
export function FlexPipeView({ config, width, height, alt, stopped = false }: FlexPipeViewProps) {
  const prefix = `fp${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const settings = readPipeSettings(config)
  const w = Math.max(1, Math.round(width))
  const h = Math.max(1, Math.round(height))
  // userSpaceOnUse keeps gradients visible on straight horizontal/vertical paths (zero-height/width bbox).
  const pipePaint = useSvgPaint(settings.color, `${prefix}-pipe`, {
    gradientUnits: 'userSpaceOnUse',
    width: w,
    height: h,
  })
  const flowPaint = useSvgPaint(settings.flowColor, `${prefix}-flow`, {
    gradientUnits: 'userSpaceOnUse',
    width: w,
    height: h,
  })
  const paintedSettings: PipeSettings = {
    ...settings,
    color: pipePaint.paint,
    flowColor: flowPaint.paint,
  }
  const { shape, inlet, bendRadius, diameter, render } = settings
  const geometry = useMemo(
    () => buildPipeGeometry({ shape, inlet, bendRadius, diameter, render }, w, h),
    [shape, inlet, bendRadius, diameter, render, w, h],
  )
  const flowing = settings.flowing && !stopped
  const animated = flowing && settings.animation !== 'none' && settings.speed > 0
  return (
    <svg
      role="img"
      aria-label={alt}
      width="100%"
      height="100%"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="pointer-events-none block select-none overflow-hidden"
      data-pipe-shape={shape.id}
      data-flowing={flowing ? 'true' : 'false'}
    >
      {(pipePaint.defs || flowPaint.defs) && (
        <defs>
          {pipePaint.defs}
          {flowPaint.defs}
        </defs>
      )}
      <PipeBody geometry={geometry} settings={paintedSettings} />
      {flowing && settings.fluidFill && (
        <path
          d={geometry.body}
          fill="none"
          stroke={paintedSettings.flowColor}
          strokeOpacity={render === 'flat' ? 0.45 : 0.4}
          strokeWidth={geometry.bore}
          strokeLinejoin="round"
        />
      )}
      {animated && <PipeFlow geometry={geometry} settings={paintedSettings} prefix={prefix} width={w} height={h} />}
      {render === '3d' && (
        // Glassy highlight on top of the liquid.
        <path
          d={geometry.body}
          fill="none"
          stroke="#ffffff"
          strokeOpacity={0.35}
          strokeWidth={diameter * 0.14}
          strokeLinejoin="round"
        />
      )}
      {settings.flanges && <PipeFlanges geometry={geometry} settings={paintedSettings} />}
    </svg>
  )
}

/** Pipe wall: a tube shaded with layered strokes, so bends and junctions merge seamlessly. */
function PipeBody({ geometry, settings }: { geometry: PipeGeometry; settings: PipeSettings }) {
  const { diameter, color } = settings
  const join = settings.bendRadius < 0.5 ? 'miter' : 'round'
  const stroke = (key: string, paint: string, widthFactor: number, opacity = 1) => (
    <path
      key={key}
      d={geometry.body}
      fill="none"
      stroke={paint}
      strokeOpacity={opacity}
      strokeWidth={diameter * widthFactor}
      strokeLinejoin={join}
      strokeMiterlimit={4}
    />
  )
  if (settings.render === 'flat') {
    const outline = pipeOutline(diameter)
    return (
      <g>
        {stroke('outline', color, 1)}
        {stroke('shade', '#000000', 1, 0.35)}
        <path
          d={geometry.body}
          fill="none"
          stroke={color}
          strokeWidth={Math.max(1, diameter - 2 * outline)}
          strokeLinejoin={join}
        />
      </g>
    )
  }
  return (
    <g>
      {stroke('base', color, 1)}
      {stroke('edge', '#000000', 1, 0.4)}
      {stroke('wall', color, 0.84)}
      {stroke('wall-shade', '#000000', 0.84, 0.08)}
      {stroke('body', color, 0.62)}
      {stroke('sheen', '#ffffff', 0.4, 0.22)}
    </g>
  )
}

/** Flanges at every port: a short collar wider than the pipe. */
function PipeFlanges({ geometry, settings }: { geometry: PipeGeometry; settings: PipeSettings }) {
  const size = settings.diameter * 1.4
  const depth = Math.max(2, settings.diameter * 0.3)
  return (
    <g>
      {geometry.ports.map(({ side, point }) => {
        const horizontal = side === 'left' || side === 'right'
        const x = horizontal ? (side === 'left' ? point.x : point.x - depth) : point.x - size / 2
        const y = horizontal ? point.y - size / 2 : side === 'top' ? point.y : point.y - depth
        return (
          <g key={side}>
            <rect
              x={x}
              y={y}
              width={horizontal ? depth : size}
              height={horizontal ? size : depth}
              rx={Math.min(2, depth / 3)}
              fill={settings.color}
            />
            <rect
              x={x}
              y={y}
              width={horizontal ? depth : size}
              height={horizontal ? size : depth}
              rx={Math.min(2, depth / 3)}
              fill="#000000"
              fillOpacity={0.25}
              stroke="#000000"
              strokeOpacity={0.35}
              strokeWidth={1}
            />
          </g>
        )
      })}
    </g>
  )
}

interface FlowProps {
  geometry: PipeGeometry
  settings: PipeSettings
  prefix: string
  width: number
  height: number
}

function PipeFlow({ geometry, settings, prefix, width, height }: FlowProps) {
  switch (settings.animation) {
    case 'arrows':
    case 'bubbles':
      return <MovingMarks geometry={geometry} settings={settings} />
    case 'shine':
      return <ShineFlow geometry={geometry} settings={settings} prefix={prefix} width={width} height={height} />
    default:
      return <DashFlow geometry={geometry} settings={settings} />
  }
}

/** Dashes of liquid running along every run. */
function DashFlow({ geometry, settings }: Pick<FlowProps, 'geometry' | 'settings'>) {
  const width = Math.max(1, geometry.bore * settings.size)
  const period = Math.max(width * 2, settings.spacing)
  const dash = period / 2
  const duration = flowDuration(period, settings.speed)
  return (
    <g>
      {geometry.runs.map((run, index) => (
        <path
          key={index}
          d={run.d}
          fill="none"
          stroke={settings.flowColor}
          strokeWidth={width}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={`${round(Math.max(0.1, dash - width))} ${round(period - Math.max(0.1, dash - width))}`}
        >
          <animate
            attributeName="stroke-dashoffset"
            from="0"
            to={String(round(settings.reverse ? period : -period))}
            dur={`${round(duration)}s`}
            repeatCount="indefinite"
          />
        </path>
      ))}
    </g>
  )
}

/** Arrows or bubbles sliding along every run (SVG motion along the run path). */
function MovingMarks({ geometry, settings }: Pick<FlowProps, 'geometry' | 'settings'>) {
  const size = Math.max(2, geometry.bore * settings.size)
  return (
    <g>
      {geometry.runs.map((run, runIndex) => (
        <RunMarks key={runIndex} run={run} runIndex={runIndex} settings={settings} size={size} bore={geometry.bore} />
      ))}
    </g>
  )
}

function RunMarks({
  run,
  runIndex,
  settings,
  size,
  bore,
}: {
  run: PipeRun
  runIndex: number
  settings: PipeSettings
  size: number
  bore: number
}) {
  const count = Math.max(1, Math.round(run.length / Math.max(size * 1.5, settings.spacing)))
  const duration = flowDuration(run.length, settings.speed)
  const marks: ReactNode[] = []
  for (let index = 0; index < count; index += 1) {
    const begin = `${round(-(duration * index) / count)}s`
    const motion = (
      <animateMotion
        dur={`${round(duration)}s`}
        begin={begin}
        repeatCount="indefinite"
        path={run.d}
        rotate={settings.reverse ? 'auto-reverse' : 'auto'}
        keyPoints={settings.reverse ? '1;0' : '0;1'}
        keyTimes="0;1"
        calcMode="linear"
      />
    )
    if (settings.animation === 'arrows') {
      const half = size / 2
      marks.push(
        <g key={index}>
          {motion}
          <path
            d={`M ${round(-half * 0.6)} ${round(-half)} L ${round(half * 0.6)} 0 L ${round(-half * 0.6)} ${round(half)}`}
            fill="none"
            stroke={settings.flowColor}
            strokeWidth={Math.max(1.2, size * 0.28)}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>,
      )
    } else {
      // Bubbles: a deterministic mix of sizes and offsets across the bore.
      const seed = (index * 7 + runIndex * 3) % 5
      const radius = (size / 2) * (0.55 + seed * 0.11)
      const offset = ((seed % 3) - 1) * Math.max(0, bore / 2 - radius) * 0.6
      marks.push(
        <g key={index}>
          {motion}
          <circle
            cx={0}
            cy={round(offset)}
            r={round(radius)}
            fill={settings.flowColor}
            fillOpacity={0.85}
            stroke="#ffffff"
            strokeOpacity={0.7}
            strokeWidth={Math.max(0.5, radius * 0.25)}
          />
        </g>,
      )
    }
  }
  return <g>{marks}</g>
}

/** A soft band of light sweeping along the pipe, kept inside the bore. */
function ShineFlow({ geometry, settings, prefix, width, height }: FlowProps) {
  const maskId = `${prefix}-bore`
  const blurId = `${prefix}-blur`
  const band = Math.max(geometry.bore * 2, settings.spacing)
  return (
    <g>
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
          <path d={geometry.body} fill="none" stroke="#ffffff" strokeWidth={geometry.bore} strokeLinejoin="round" />
        </mask>
        {/* User space: the bounding box of a straight run has no height, which would hide the band. */}
        <filter id={blurId} filterUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
          <feGaussianBlur stdDeviation={round(Math.max(1, band * 0.12))} />
        </filter>
      </defs>
      <g mask={`url(#${maskId})`}>
        {geometry.runs.map((run, index) => {
          const period = run.length + band * 2
          const duration = flowDuration(period, settings.speed)
          return (
            <g key={index} filter={`url(#${blurId})`}>
              <path
                d={run.d}
                fill="none"
                stroke={settings.flowColor}
                strokeWidth={geometry.bore * 1.4}
                strokeDasharray={`${round(band)} ${round(period - band)}`}
              >
                <ShineMotion period={period} duration={duration} reverse={settings.reverse} band={band} />
              </path>
              <path
                d={run.d}
                fill="none"
                stroke="#ffffff"
                strokeOpacity={0.8}
                strokeWidth={geometry.bore * 0.5}
                strokeDasharray={`${round(band * 0.5)} ${round(period - band * 0.5)}`}
              >
                <ShineMotion
                  period={period}
                  duration={duration}
                  reverse={settings.reverse}
                  band={band}
                  shift={band * 0.25}
                />
              </path>
            </g>
          )
        })}
      </g>
    </g>
  )
}

function ShineMotion({
  period,
  duration,
  reverse,
  band,
  shift = 0,
}: {
  period: number
  duration: number
  reverse: boolean
  band: number
  shift?: number
}) {
  // The band starts just before the run and leaves it at the far end.
  const start = band - shift
  const end = start - period
  return (
    <animate
      attributeName="stroke-dashoffset"
      from={String(round(reverse ? end : start))}
      to={String(round(reverse ? start : end))}
      dur={`${round(duration)}s`}
      repeatCount="indefinite"
    />
  )
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}
