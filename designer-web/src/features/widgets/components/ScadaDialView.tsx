import { useId } from 'react'
import { useSvgPaint } from '@/common/utils/color-paint.utils'
import { DIAL_DEFAULTS, type DialStyle } from '../constants/scada-dial.constants'
import type { WidgetConfig } from '../types'
import { dialAngle, dialTickLabels, dialValueText, readDialSettings } from '../utils/scada-dial.utils'

interface ScadaDialViewProps {
  config: WidgetConfig
  alt: string
  locale?: string
}

interface DialTheme {
  bezel: [string, string, string]
  face: [string, string]
  rim: string
  tick: string
  label: string
  unit: string
  needle: string
  hub: string
  glare: number
  band: string
}

const THEMES: Readonly<Record<DialStyle, DialTheme>> = {
  classic: {
    bezel: ['var(--hmi-surface)', 'var(--hmi-border)', 'var(--hmi-text-secondary)'],
    face: ['var(--hmi-surface)', 'var(--hmi-border-subtle)'],
    rim: 'var(--hmi-text-secondary)',
    tick: 'var(--hmi-text-secondary)',
    label: 'var(--hmi-text-secondary)',
    unit: 'var(--hmi-text)',
    needle: '#dc2626',
    hub: 'var(--hmi-text-secondary)',
    glare: 0.22,
    band: 'var(--hmi-border)',
  },
  dark: {
    bezel: ['#475569', '#1e293b', '#020617'],
    face: ['#1e293b', '#020617'],
    rim: '#000000',
    tick: '#e2e8f0',
    label: '#cbd5e1',
    unit: '#f8fafc',
    needle: '#f97316',
    hub: '#e2e8f0',
    glare: 0.08,
    band: '#334155',
  },
  industrial: {
    bezel: ['#334155', '#0f172a', '#000000'],
    face: ['#f8fafc', '#e2e8f0'],
    rim: '#000000',
    tick: '#0f172a',
    label: '#0f172a',
    unit: '#0f172a',
    needle: '#0f172a',
    hub: '#b91c1c',
    glare: 0.18,
    band: '#22c55e',
  },
  semi: {
    bezel: ['var(--hmi-surface)', 'var(--hmi-border)', 'var(--hmi-text-secondary)'],
    face: ['var(--hmi-surface)', 'var(--hmi-surface-muted)'],
    rim: 'var(--hmi-text-secondary)',
    tick: 'var(--hmi-text-secondary)',
    label: 'var(--hmi-text-secondary)',
    unit: 'var(--hmi-text)',
    needle: 'var(--hmi-accent)',
    hub: 'var(--hmi-text-secondary)',
    glare: 0.2,
    band: 'var(--hmi-border-subtle)',
  },
  flat: {
    bezel: ['var(--hmi-text-secondary)', 'var(--hmi-text-secondary)', 'var(--hmi-text-secondary)'],
    face: ['var(--hmi-surface)', 'var(--hmi-surface)'],
    rim: 'var(--hmi-text-secondary)',
    tick: 'var(--hmi-text-secondary)',
    label: 'var(--hmi-text-secondary)',
    unit: 'var(--hmi-text)',
    needle: 'var(--hmi-text)',
    hub: 'var(--hmi-text)',
    glare: 0,
    band: 'var(--hmi-border-subtle)',
  },
}

function polar(cx: number, cy: number, radius: number, degrees: number) {
  const radians = (degrees * Math.PI) / 180
  return { x: cx + Math.sin(radians) * radius, y: cy - Math.cos(radians) * radius }
}

/** Labelled major ticks when they are thinned: even ones and the last, never two side by side. */
function sparseLabel(index: number, last: number): boolean {
  if (index === last) return true
  if (last % 2 === 1 && index === last - 1) return false
  return index % 2 === 0
}

/** Scale numbers as large as the face allows: short ones 18 units, long ones shrink to fit between ticks. */
function labelSize(label: string): number {
  return round(Math.min(18, 40 / Math.max(1, label.length * 0.6)))
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}

/** Arc between two angles (0 = up, clockwise). */
function arcPath(cx: number, cy: number, radius: number, from: number, to: number): string {
  const start = polar(cx, cy, radius, from)
  const end = polar(cx, cy, radius, to)
  const large = Math.abs(to - from) > 180 ? 1 : 0
  return `M ${round(start.x)} ${round(start.y)} A ${radius} ${radius} 0 ${large} 1 ${round(end.x)} ${round(end.y)}`
}

/**
 * Face of a dial gauge (ICON widget, `iconSet: 'gauge'`): bezel, scale from min to max with the
 * unit, optional low/high zones and a needle that eases to the value; the unit is written large under the hub. The
 * drawing keeps its proportions inside the widget frame.
 */
export function ScadaDialView({ config, alt, locale }: ScadaDialViewProps) {
  const prefix = `dl${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const settings = readDialSettings(config)
  const { style } = settings
  const theme = THEMES[style.id]
  const semi = style.id === 'semi'
  const cx = 100
  const cy = 100
  const bezel = semi ? 94 : 96
  const face = semi ? 86 : 86
  const tickOuter = 76
  const fractionOf = (value: number) => (value - settings.min) / (settings.max - settings.min)
  const angle = dialAngle(style, settings.fraction)
  const statusColor =
    settings.status === 'high'
      ? DIAL_DEFAULTS.highColor
      : settings.status === 'low'
        ? DIAL_DEFAULTS.lowColor
        : undefined
  const labels = dialTickLabels(settings, locale)
  // Long numbers (e.g. 2.400) on every major tick would touch: then every other one is labelled.
  const sparse = Math.max(...labels.map((label) => label.length)) * (semi ? 1.3 : 1) >= 5
  const minor = 5
  const ticks: { angle: number; major: boolean; label?: string }[] = []
  for (let index = 0; index <= settings.majorTicks * minor; index += 1) {
    const major = index % minor === 0
    ticks.push({
      angle: dialAngle(style, index / (settings.majorTicks * minor)),
      major,
      label: major && (!sparse || sparseLabel(index / minor, settings.majorTicks)) ? labels[index / minor] : undefined,
    })
  }
  const zones: { from: number; to: number; color: string }[] = []
  if (settings.low !== undefined) zones.push({ from: 0, to: fractionOf(settings.low), color: DIAL_DEFAULTS.lowColor })
  if (settings.high !== undefined)
    zones.push({ from: fractionOf(settings.high), to: 1, color: DIAL_DEFAULTS.highColor })
  if (style.id === 'industrial' && zones.length > 0) {
    const from = settings.low !== undefined ? fractionOf(settings.low) : 0
    const to = settings.high !== undefined ? fractionOf(settings.high) : 1
    if (to > from) zones.push({ from, to, color: DIAL_DEFAULTS.normalColor })
  }
  const outline = semi
    ? `${arcPath(cx, cy, bezel, -90, 90)} L ${cx + bezel} ${cy + 34} Q ${cx + bezel} ${cy + 38} ${cx + bezel - 4} ${cy + 38} L ${cx - bezel + 4} ${cy + 38} Q ${cx - bezel} ${cy + 38} ${cx - bezel} ${cy + 34} Z`
    : undefined
  const faceShape = semi
    ? `${arcPath(cx, cy, face, -90, 90)} L ${cx + face} ${cy + 30} L ${cx - face} ${cy + 30} Z`
    : undefined
  const valueText = dialValueText(settings, locale)
  // The unit is the big caption under the hub; long units shrink to stay inside the face.
  const unitSize = Math.min(semi ? 18 : 22, (semi ? 120 : 100) / Math.max(1, settings.unit.length * 0.6))
  const needleLength = semi ? 72 : 68
  const needlePaint = useSvgPaint(settings.needleColor ?? theme.needle, `${prefix}-needle`)
  const unitPaint = useSvgPaint(settings.unitColor ?? theme.unit, `${prefix}-unit`)

  return (
    <svg
      role="img"
      aria-label={alt || `${valueText}${settings.unit ? ` ${settings.unit}` : ''}`}
      viewBox={`0 0 ${style.width} ${style.height}`}
      preserveAspectRatio="xMidYMid meet"
      className="pointer-events-none block h-full w-full select-none"
      data-dial-style={style.id}
      data-dial-status={settings.status}
    >
      <defs>
        <linearGradient id={`${prefix}-bezel`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={theme.bezel[0]} />
          <stop offset="0.5" stopColor={theme.bezel[1]} />
          <stop offset="1" stopColor={theme.bezel[2]} />
        </linearGradient>
        <radialGradient id={`${prefix}-face`} cx="50%" cy="45%" r="60%">
          <stop offset="0.75" stopColor={theme.face[0]} />
          <stop offset="1" stopColor={theme.face[1]} />
        </radialGradient>
        {needlePaint.defs}
        {unitPaint.defs}
      </defs>

      {/* Bezel and face */}
      {semi ? (
        <>
          <path d={outline} fill={`url(#${prefix}-bezel)`} stroke={theme.rim} strokeWidth={1.5} />
          <path d={faceShape} fill={`url(#${prefix}-face)`} />
        </>
      ) : style.id === 'flat' ? (
        <circle cx={cx} cy={cy} r={bezel - 2} fill={theme.face[0]} stroke={theme.rim} strokeWidth={4} />
      ) : (
        <>
          <circle cx={cx} cy={cy} r={bezel} fill={`url(#${prefix}-bezel)`} stroke={theme.rim} strokeWidth={1.5} />
          <circle cx={cx} cy={cy} r={face + 3} fill={theme.rim} fillOpacity={0.6} />
          <circle cx={cx} cy={cy} r={face} fill={`url(#${prefix}-face)`} />
        </>
      )}

      {/* Scale band and zones */}
      <path
        d={arcPath(cx, cy, tickOuter + 3, -style.sweep / 2, style.sweep / 2)}
        fill="none"
        stroke={theme.band}
        strokeWidth={style.id === 'industrial' && zones.length === 0 ? 5 : 3}
        strokeOpacity={style.id === 'industrial' && zones.length === 0 ? 0.9 : 0.7}
      />
      {(style.id === 'dark' || semi) && settings.value !== undefined && settings.fraction > 0 && (
        // Value arc: how full the scale is.
        <path
          d={arcPath(cx, cy, tickOuter + 3, -style.sweep / 2, angle)}
          fill="none"
          stroke={statusColor ?? (semi ? 'var(--hmi-accent)' : '#22d3ee')}
          strokeWidth={5}
          strokeLinecap="round"
          data-dial-progress=""
        />
      )}
      {zones.map((zone, index) => (
        <path
          key={index}
          data-dial-zone={zone.color}
          d={arcPath(
            cx,
            cy,
            tickOuter + 3,
            dialAngle(style, Math.max(0, zone.from)),
            dialAngle(style, Math.min(1, zone.to)),
          )}
          fill="none"
          stroke={zone.color}
          strokeWidth={5}
        />
      ))}

      {/* Ticks and labels */}
      <g data-dial-scale="">
        {ticks.map((tick, index) => {
          const outer = polar(cx, cy, tickOuter, tick.angle)
          const inner = polar(cx, cy, tick.major ? tickOuter - 11 : tickOuter - 6, tick.angle)
          const text = polar(cx, cy, tickOuter - (semi ? 25 : 26), tick.angle)
          return (
            <g key={index}>
              <line
                x1={round(inner.x)}
                y1={round(inner.y)}
                x2={round(outer.x)}
                y2={round(outer.y)}
                stroke={theme.tick}
                strokeWidth={tick.major ? 2 : 1}
                strokeLinecap="round"
              />
              {tick.label !== undefined && (
                <text
                  x={round(text.x)}
                  y={round(text.y)}
                  dy="0.35em"
                  textAnchor="middle"
                  fontSize={labelSize(tick.label)}
                  fontWeight={700}
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                  fill={theme.label}
                >
                  {tick.label}
                </text>
              )}
            </g>
          )
        })}
      </g>

      {/* Title and unit */}
      {settings.label && (
        <text
          x={cx}
          y={semi ? cy - 22 : cy + 28}
          textAnchor="middle"
          fontSize={11}
          fontWeight={800}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
          fill={theme.label}
        >
          {settings.label}
        </text>
      )}
      {settings.unit && (
        <text
          data-dial-unit=""
          x={cx}
          y={semi ? cy + 19 : cy + 58}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={round(unitSize)}
          fontWeight={800}
          fontFamily="ui-sans-serif, system-ui, sans-serif"
          fill={unitPaint.paint}
        >
          {settings.unit}
        </text>
      )}

      {/* Needle */}
      <g
        data-dial-needle={round(angle)}
        style={{
          transformOrigin: `${cx}px ${cy}px`,
          transform: `rotate(${round(angle)}deg)`,
          transition: 'transform 600ms cubic-bezier(0.34, 1.3, 0.64, 1)',
        }}
      >
        <path
          d={`M ${cx - 3.5} ${cy + 12} L ${cx} ${cy - needleLength} L ${cx + 3.5} ${cy + 12} Z`}
          fill="#000000"
          fillOpacity={0.18}
          transform="translate(2 2)"
        />
        <path
          d={`M ${cx - 3.5} ${cy + 12} L ${cx} ${cy - needleLength} L ${cx + 3.5} ${cy + 12} Z`}
          fill={needlePaint.paint}
        />
      </g>
      <circle cx={cx} cy={cy} r={8} fill={theme.hub} />
      <circle cx={cx} cy={cy} r={3.5} fill={style.id === 'dark' ? '#0f172a' : 'var(--hmi-surface-muted)'} />

      {/* Glass glare */}
      {theme.glare > 0 && !semi && (
        <path
          d={`M ${cx - 62} ${cy - 30} A ${face} ${face} 0 0 1 ${cx + 62} ${cy - 30} Q ${cx} ${cy - 52} ${cx - 62} ${cy - 30} Z`}
          fill="#ffffff"
          fillOpacity={theme.glare}
        />
      )}
    </svg>
  )
}
