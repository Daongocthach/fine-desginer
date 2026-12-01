import { useEffect, useId, useMemo, useState } from 'react'
import { paintFallbackColor, useSvgPaint } from '@/common/utils/color-paint.utils'
import type { ScadaTankBody } from '../constants/scada-tank-body.constants'
import { SCADA_TREND_HOLD_MS } from '../constants/scada-tank-body.constants'
import {
  readTankLiquid,
  tankBodyGeometry,
  tankLevelText,
  tankScaleTicks,
  type TankLiquidSettings,
} from '../utils/scada-tank-body.utils'
import type { WidgetConfig } from '../types'

interface ScadaTankLiquidProps {
  body: ScadaTankBody
  config: WidgetConfig
  /** Size of the drawing (viewBox units). */
  viewWidth: number
  viewHeight: number
  /** The drawing is stretched over the frame instead of keeping its proportions. */
  fill: boolean
  locale?: string
}

type Trend = 'up' | 'down' | null

/** Direction the level last moved in, kept for a few seconds after each change. */
function useTrend(value: number | undefined, enabled: boolean): Trend {
  const [state, setState] = useState<{ value: number | undefined; trend: Trend; change: number }>({
    value,
    trend: null,
    change: 0,
  })
  if (value !== state.value) {
    const trend: Trend = value !== undefined && state.value !== undefined ? (value > state.value ? 'up' : 'down') : null
    setState({ value, trend, change: state.change + 1 })
  }
  useEffect(() => {
    if (!state.trend) return
    const timer = window.setTimeout(() => setState((current) => ({ ...current, trend: null })), SCADA_TREND_HOLD_MS)
    return () => window.clearTimeout(timer)
  }, [state.change, state.trend])
  return enabled ? state.trend : null
}

/**
 * Liquid of a tank symbol drawn inside its body: it rises and falls with the level (eased over
 * the level time), with a moving surface, high/low thresholds that change its color, a scale,
 * the value and a rising/falling arrow. Drawn over the symbol in the drawing's coordinates.
 */
export function ScadaTankLiquid({ body, config, viewWidth, viewHeight, fill, locale }: ScadaTankLiquidProps) {
  const prefix = `tl${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const settings = readTankLiquid(config)
  const liquidPaint = useSvgPaint(settings.color, `${prefix}-liq`)
  const highPaint = useSvgPaint(settings.highColor, `${prefix}-hi`)
  const lowPaint = useSvgPaint(settings.lowColor, `${prefix}-lo`)
  const paintedSettings: TankLiquidSettings = {
    ...settings,
    color: liquidPaint.paint,
    highColor: highPaint.paint,
    lowColor: lowPaint.paint,
  }
  const geometry = useMemo(() => tankBodyGeometry(body, viewWidth, viewHeight), [body, viewWidth, viewHeight])
  const trend = useTrend(settings.value, settings.trend)
  const { top, bottom, left, right } = geometry
  const bodyHeight = bottom - top
  const bodyWidth = right - left
  const levelY = (fraction: number) => bottom - fraction * bodyHeight
  const surface = settings.value === undefined ? bottom : levelY(settings.fraction)
  const amplitude = settings.wave ? Math.max(0.4, bodyHeight * 0.012) : 0
  const wavelength = Math.max(4, bodyWidth / 3)
  const opaque = Boolean(body.cover)
  const unit = Math.min(bodyWidth, bodyHeight)
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox={`0 0 ${viewWidth} ${viewHeight}`}
      preserveAspectRatio={fill ? 'none' : 'xMidYMid meet'}
      data-tank-level={settings.value === undefined ? '' : String(Math.round(settings.fraction * 1000) / 10)}
      data-tank-status={settings.status}
    >
      <defs>
        <clipPath id={`${prefix}-body`}>
          <path d={geometry.path} />
        </clipPath>
        <linearGradient id={`${prefix}-shade`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000000" stopOpacity={0.28} />
          <stop offset="0.35" stopColor="#ffffff" stopOpacity={0.18} />
          <stop offset="0.65" stopColor="#ffffff" stopOpacity={0.06} />
          <stop offset="1" stopColor="#000000" stopOpacity={0.3} />
        </linearGradient>
        <linearGradient id={`${prefix}-depth`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity={0.22} />
          <stop offset="0.25" stopColor="#ffffff" stopOpacity={0} />
          <stop offset="1" stopColor="#000000" stopOpacity={0.38} />
        </linearGradient>
        {liquidPaint.defs}
        {highPaint.defs}
        {lowPaint.defs}
      </defs>
      {body.cover && <path d={geometry.path} fill={body.cover} />}
      <g clipPath={`url(#${prefix}-body)`}>
        <g
          data-tank-surface={Math.round(surface * 100) / 100}
          style={{
            transform: `translate(0px, ${Math.round(surface * 100) / 100}px)`,
            transition: `transform ${settings.durationMs}ms cubic-bezier(0.2, 0.7, 0.3, 1)`,
          }}
        >
          <Liquid
            settings={paintedSettings}
            left={left}
            width={bodyWidth}
            depth={bodyHeight + amplitude * 2}
            amplitude={amplitude}
            wavelength={wavelength}
            opacity={opaque ? 1 : settings.opacity}
            shade={`url(#${prefix}-${opaque ? 'depth' : 'shade'})`}
          />
        </g>
        {opaque && (
          // Glass glare over the window, as in the original artwork.
          <path
            d={`M ${left + bodyWidth * 0.04} ${top} L ${left + bodyWidth * 0.2} ${top} L ${left + bodyWidth * 0.07} ${bottom} L ${left + bodyWidth * 0.02} ${bottom} Z`}
            fill="#ffffff"
            fillOpacity={0.14}
          />
        )}
        <Thresholds settings={paintedSettings} left={left} right={right} levelY={levelY} unit={unit} />
        {settings.scale && (
          <Scale
            settings={settings}
            left={left}
            levelY={levelY}
            unit={unit}
            locale={locale}
            dark={isDark(body.cover)}
          />
        )}
      </g>
      {body.outline && (
        <path
          d={geometry.path}
          fill="none"
          stroke={body.outline}
          strokeOpacity={0.87}
          strokeWidth={Math.max(1, Math.min(viewWidth, viewHeight) * 0.004)}
        />
      )}
      {body.readout ? (
        <DigitalReadout
          text={tankLevelText(settings, locale)}
          title={settings.title}
          trend={trend}
          x={(left + right) / 2}
          y={(body.readout.y / 100) * viewHeight}
          width={(body.readout.width / 100) * viewWidth}
          settings={paintedSettings}
          glowColor={paintFallbackColor(
            settings.status === 'high'
              ? settings.highColor
              : settings.status === 'low'
                ? settings.lowColor
                : '#38bdf8',
          )}
        />
      ) : (
        <LevelBadge
          text={tankLevelText(settings, locale)}
          trend={trend}
          x={(left + right) / 2}
          y={top + bodyHeight * 0.14}
          unit={unit}
          status={settings.status}
          settings={paintedSettings}
        />
      )}
    </svg>
  )
}

function Liquid({
  settings,
  left,
  width,
  depth,
  amplitude,
  wavelength,
  opacity,
  shade,
}: {
  settings: TankLiquidSettings
  left: number
  width: number
  depth: number
  amplitude: number
  wavelength: number
  opacity: number
  shade: string
}) {
  const round = (value: number) => Math.round(value * 100) / 100
  if (amplitude <= 0) {
    return (
      <g>
        <rect
          x={round(left)}
          y={0}
          width={round(width)}
          height={round(depth)}
          fill={settings.color}
          fillOpacity={opacity}
        />
        <rect x={round(left)} y={0} width={round(width)} height={round(depth)} fill={shade} />
      </g>
    )
  }
  // Wave from one wavelength before the body to one after, sliding by one wavelength.
  const start = left - wavelength
  const end = left + width + wavelength
  const half = wavelength / 2
  let d = `M ${round(start)} 0`
  for (let x = start; x < end; x += wavelength) {
    d += ` Q ${round(x + half / 2)} ${round(-amplitude)} ${round(x + half)} 0 T ${round(x + wavelength)} 0`
  }
  d += ` V ${round(depth)} H ${round(start)} Z`
  return (
    <g>
      <g>
        <animateTransform
          attributeName="transform"
          type="translate"
          from="0 0"
          to={`${round(wavelength)} 0`}
          dur="2.4s"
          repeatCount="indefinite"
        />
        <path d={d} fill={settings.color} fillOpacity={opacity} />
      </g>
      <rect x={round(left)} y={round(-amplitude)} width={round(width)} height={round(depth + amplitude)} fill={shade} />
      <rect
        x={round(left)}
        y={round(-amplitude * 0.2)}
        width={round(width)}
        height={round(Math.max(0.6, amplitude))}
        fill="#ffffff"
        fillOpacity={0.35}
      />
    </g>
  )
}

function Thresholds({
  settings,
  left,
  right,
  levelY,
  unit,
}: {
  settings: TankLiquidSettings
  left: number
  right: number
  levelY: (fraction: number) => number
  unit: number
}) {
  const lines: { key: string; fraction: number; color: string; label: string }[] = []
  if (settings.highFraction !== undefined)
    lines.push({ key: 'high', fraction: settings.highFraction, color: settings.highColor, label: 'H' })
  if (settings.lowFraction !== undefined)
    lines.push({ key: 'low', fraction: settings.lowFraction, color: settings.lowColor, label: 'L' })
  const size = unit * 0.07
  return (
    <g>
      {lines.map((line) => {
        const y = levelY(line.fraction)
        return (
          <g key={line.key} data-tank-threshold={line.key}>
            <line
              x1={left}
              x2={right}
              y1={y}
              y2={y}
              stroke={line.color}
              strokeWidth={Math.max(0.5, unit * 0.008)}
              strokeDasharray={`${unit * 0.04} ${unit * 0.025}`}
            />
            <text
              x={right - unit * 0.04}
              y={y - unit * 0.015}
              textAnchor="end"
              fontSize={size}
              fontWeight={700}
              fill={line.color}
              stroke="#ffffff"
              strokeWidth={size * 0.12}
              paintOrder="stroke"
            >
              {line.label}
            </text>
          </g>
        )
      })}
    </g>
  )
}

function Scale({
  settings,
  left,
  levelY,
  unit,
  locale,
  dark,
}: {
  settings: TankLiquidSettings
  left: number
  levelY: (fraction: number) => number
  unit: number
  locale?: string
  /** Dark empty part (e.g. the raw water basin): light ticks without a halo. */
  dark: boolean
}) {
  const x = left + unit * 0.06
  const size = unit * 0.055
  const color = dark ? '#e2e8f0' : '#0f172a'
  const halo = dark ? '#020617' : '#ffffff'
  return (
    <g data-tank-scale="">
      {tankScaleTicks(settings, locale).map((tick) => {
        // Labels at the ends stay inside the body.
        const y = Math.min(levelY(0) - size * 0.3, Math.max(levelY(1) + size, levelY(tick.fraction) + size * 0.35))
        return (
          <g key={tick.fraction}>
            <line
              x1={x - unit * 0.035}
              x2={x}
              y1={levelY(tick.fraction)}
              y2={levelY(tick.fraction)}
              stroke={color}
              strokeWidth={Math.max(0.4, unit * 0.006)}
            />
            <text
              x={x + unit * 0.015}
              y={y}
              fontSize={size}
              fill={color}
              stroke={halo}
              strokeOpacity={0.7}
              strokeWidth={size * 0.15}
              paintOrder="stroke"
            >
              {tick.label}
            </text>
          </g>
        )
      })}
    </g>
  )
}

function LevelBadge({
  text,
  trend,
  x,
  y,
  unit,
  status,
  settings,
}: {
  text: string
  trend: Trend
  x: number
  y: number
  unit: number
  status: TankLiquidSettings['status']
  settings: TankLiquidSettings
}) {
  if (!text && !trend) return null
  const size = unit * 0.085
  const arrow = trend ? (trend === 'up' ? '▲' : '▼') : ''
  const label = [text, arrow].filter(Boolean).join(' ')
  const width = Math.max(size * 1.6, label.length * size * 0.62 + size * 0.8)
  const height = size * 1.5
  const border = status === 'high' ? settings.highColor : status === 'low' ? settings.lowColor : '#38bdf8'
  return (
    <g data-tank-badge="" data-tank-trend={trend ?? ''}>
      <rect
        x={x - width / 2}
        y={y - height / 2}
        width={width}
        height={height}
        rx={height * 0.25}
        fill="#020617"
        fillOpacity={0.82}
        stroke={border}
        strokeWidth={Math.max(0.5, size * 0.08)}
      />
      <text x={x} y={y + size * 0.36} textAnchor="middle" fontSize={size} fontWeight={700} fill="#e0f2fe">
        {text}
        {arrow && (
          <tspan dx={text ? size * 0.3 : 0} fill={trend === 'up' ? '#4ade80' : '#fbbf24'}>
            {arrow}
          </tspan>
        )}
      </text>
    </g>
  )
}

/**
 * Digital panel of the template tanks: an optional name plate (e.g. LT-101) over a large
 * glowing number, its border and digits colored by the high/low status, with the trend arrow.
 */
function DigitalReadout({
  text,
  title,
  trend,
  x,
  y,
  width,
  settings,
  glowColor,
}: {
  text: string
  title: string
  trend: Trend
  x: number
  y: number
  width: number
  settings: TankLiquidSettings
  glowColor: string
}) {
  if (!text && !trend && !title) return null
  const height = width * 0.36
  const size = height * 0.58
  const accent =
    settings.status === 'high' ? settings.highColor : settings.status === 'low' ? settings.lowColor : '#38bdf8'
  const digits = settings.status === 'normal' ? '#7dd3fc' : accent
  // Long values shrink to stay inside the panel.
  const chars = text.length + (trend ? 2 : 0)
  const fontSize = Math.min(size, (width * 0.9) / Math.max(1, chars * 0.62))
  const titleHeight = height * 0.55
  return (
    <g data-tank-readout="" data-tank-trend={trend ?? ''}>
      {title && (
        <g>
          <rect
            x={x - width * 0.42}
            y={y - height / 2 - titleHeight - height * 0.12}
            width={width * 0.84}
            height={titleHeight}
            rx={titleHeight * 0.22}
            fill="#0f172a"
            fillOpacity={0.88}
            stroke="#64748b"
            strokeWidth={Math.max(0.5, height * 0.03)}
          />
          <text
            x={x}
            y={y - height / 2 - height * 0.12 - titleHeight * 0.3}
            textAnchor="middle"
            fontSize={titleHeight * 0.6}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
            fontWeight={600}
            letterSpacing={titleHeight * 0.04}
            fill="#cbd5e1"
          >
            {title}
          </text>
        </g>
      )}
      {(text || trend) && (
        <g>
          <rect
            x={x - width / 2}
            y={y - height / 2}
            width={width}
            height={height}
            rx={height * 0.2}
            fill="#020617"
            fillOpacity={0.92}
            stroke={accent}
            strokeWidth={Math.max(0.8, height * 0.05)}
            style={{ filter: `drop-shadow(0 0 ${Math.max(1, height * 0.12)}px ${glowColor})` }}
          />
          <text
            x={x}
            y={y + fontSize * 0.36}
            textAnchor="middle"
            fontSize={fontSize}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
            fontWeight={700}
            fill={digits}
          >
            {text}
            {trend && (
              <tspan dx={fontSize * 0.25} fontSize={fontSize * 0.7} fill={trend === 'up' ? '#4ade80' : '#fbbf24'}>
                {trend === 'up' ? '▲' : '▼'}
              </tspan>
            )}
          </text>
        </g>
      )}
    </g>
  )
}

/** True for a dark hex color (by perceived luminance). */
function isDark(color: string | undefined): boolean {
  const solid = color ? paintFallbackColor(color, '') : ''
  const match = solid.match(/^#([0-9a-f]{6})$/i)
  if (!match) return false
  const value = parseInt(match[1], 16)
  const luminance = 0.299 * ((value >> 16) & 255) + 0.587 * ((value >> 8) & 255) + 0.114 * (value & 255)
  return luminance < 110
}
