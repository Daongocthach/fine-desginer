import { isGradientPaint, paintFallbackColor, paintToCss, useSvgPaint } from '@/common/utils/color-paint.utils'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Activity } from 'lucide-react'
import { DynamicIcon, type IconName } from 'lucide-react/dynamic'
import type { WidgetComponentProps } from '../types'
import { useWidgetLocale } from '../hooks/useWidgetLocale'
import { useWidgetSampleMode } from '../hooks/useWidgetSampleMode'
import { iconSetOf, scadaSymbol } from '../utils/scada-symbols.utils'
import { scadaFillsFrame } from '../utils/scada-resize.utils'
import { formatWidgetNumber, widgetNumber as number, widgetText as text } from '../utils/widget-values.utils'
import { svgIconUrl } from '../utils/svg-icon.utils'
import { ScadaSymbolView } from './ScadaSymbolView'
import { FlexPipeView } from './FlexPipeView'
import { ScadaDialView } from './ScadaDialView'
import { ScadaAnimationLayer } from './ScadaAnimationLayer'
import { isScadaAnimationRunning, readScadaAnimation, scadaAnimationModeOf } from '../utils/scada-animation.utils'
import { pipeConditionUnavailable } from '../utils/flex-pipe.utils'
import { iconNameSet } from './dashboard-icons'

function IconGraphic({ widget, values, runtime, tagSnapshot }: WidgetComponentProps) {
  const config = widget.config
  const locale = useWidgetLocale()
  const sampleAllowed = useWidgetSampleMode(runtime)
  const lucideColor = text(config.color, 'var(--hmi-accent)')
  const lucidePaint = useSvgPaint(lucideColor, `lucide-${widget.id}`)
  // The widget frame (WidgetRenderer) paints background, border and radius.
  if (iconSetOf(config) === 'gauge') {
    return <ScadaDialView config={config} alt={text(config.alt, widget.name ?? '')} locale={locale} />
  }
  if (iconSetOf(config) === 'pipe') {
    return (
      <FlexPipeView
        config={config}
        width={widget.width}
        height={widget.height}
        alt={text(config.alt, widget.name ?? '')}
        stopped={runtime === true && pipeConditionUnavailable(widget, tagSnapshot, values)}
      />
    )
  }
  // SVG code icons can no longer be created; saved ones keep drawing.
  if (iconSetOf(config) === 'svg') {
    return <SvgCodeIcon svg={config.svg} color={config.color} alt={text(config.alt, widget.name ?? '')} />
  }
  if (iconSetOf(config) === 'scada') {
    const symbol = scadaSymbol(config.symbol)
    const fill = scadaFillsFrame(config)
    const graphic = (
      <ScadaSymbolView
        config={config}
        width={widget.width}
        height={widget.height}
        alt={text(config.alt, symbol?.title ?? '')}
      />
    )
    if (!symbol || scadaAnimationModeOf(config) === 'off') return graphic
    return (
      <ScadaAnimationLayer
        viewWidth={symbol.width}
        viewHeight={symbol.height}
        fill={fill}
        settings={readScadaAnimation(config)}
        running={isScadaAnimationRunning(widget, { runtime, snapshot: tagSnapshot, values })}
      >
        {graphic}
      </ScadaAnimationLayer>
    )
  }
  const requestedIcon = text(config.icon, 'activity')
  const iconName = (iconNameSet.has(requestedIcon) ? requestedIcon : 'activity') as IconName
  return (
    <div
      className="relative flex h-full w-full items-center justify-center p-1"
      style={lucidePaint.defs ? undefined : { color: lucideColor }}
    >
      {lucidePaint.defs && (
        <svg aria-hidden="true" width={0} height={0} className="pointer-events-none absolute">
          <defs>{lucidePaint.defs}</defs>
        </svg>
      )}
      <DynamicIcon
        name={iconName}
        color={lucidePaint.defs ? lucidePaint.paint : undefined}
        size="100%"
        className="aspect-square max-h-full max-w-full w-full h-auto select-none pointer-events-none"
        style={{ width: '100%', height: 'auto', maxWidth: '100%', maxHeight: '100%' }}
        strokeWidth={number(config.strokeWidth, 2)}
        absoluteStrokeWidth={config.absoluteStrokeWidth === true}
        fallback={() => (
          <Activity
            size="100%"
            color={lucidePaint.defs ? lucidePaint.paint : undefined}
            className="aspect-square max-h-full max-w-full w-full h-auto select-none pointer-events-none"
            style={{ width: '100%', height: 'auto', maxWidth: '100%', maxHeight: '100%' }}
          />
        )}
      />
      {Boolean(config.badgeDot) && !iconBadgeText(config, values?.badge, sampleAllowed) && (
        <span
          className="pointer-events-none absolute top-1 right-1 h-2.5 w-2.5 rounded-full"
          style={paintToCss(text(config.badgeColor, 'var(--hmi-bad)'), 'background')}
        />
      )}
      {iconBadgeText(config, values?.badge, sampleAllowed) && (
        <span
          className="pointer-events-none absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-2xs font-bold leading-none text-hmi-surface shadow ring-2 ring-hmi-surface/80"
          style={paintToCss(text(config.badgeColor, 'var(--hmi-bad)'), 'background')}
        >
          {iconBadgeText(config, values?.badge, sampleAllowed)}
        </span>
      )}
    </div>
  )
}

/**
 * Count bubble of an ICON (e.g. active alarms on a bell): the bound `badge`
 * value, else `config.badge`; `config.sampleBadge` only where sample data may show.
 * Zero hides the bubble.
 */
function iconBadgeText(config: Record<string, unknown>, bound: unknown, sampleAllowed: boolean): string | null {
  const raw =
    bound !== undefined
      ? bound
      : config.badge !== undefined
        ? config.badge
        : sampleAllowed
          ? config.sampleBadge
          : undefined
  if (raw === undefined || raw === null || raw === '') return null
  const count = Number(raw)
  if (Number.isFinite(count)) return count <= 0 ? null : count > 99 ? '99+' : String(Math.round(count))
  return String(raw)
}

/** SVG code of an ICON widget, cleaned and drawn as an image (never as live markup). */
function SvgCodeIcon({ svg, color, alt }: { svg: unknown; color: unknown; alt: string }) {
  const { t } = useTranslation()
  const url = useMemo(() => svgIconUrl(svg, color), [svg, color])
  return url ? (
    <img
      src={url}
      alt={alt}
      draggable={false}
      className="pointer-events-none h-full w-full select-none object-contain"
    />
  ) : (
    <div className="grid h-full w-full place-items-center text-3xs text-hmi-text-muted">{t('widgets.svgInvalid')}</div>
  )
}

/** One icon component for symbols, labels and optional data-driven status/readout. */
export function IconWidget(props: WidgetComponentProps) {
  const { t } = useTranslation()
  const { config } = props.widget
  const showStatus = config.iconShowStatus === true
  const showValue = config.iconShowValue === true
  // These tanks include their title and level in the drawing, including on saved widgets
  // that still enable the old footer readout.
  if (
    config.iconSet === 'scada' &&
    (config.symbol === 'template-water-tank' || config.symbol === 'template-raw-water-basin')
  )
    return <IconGraphic {...props} />
  if (!showStatus && !showValue) return <IconGraphic {...props} />
  const state = text(config.iconResolvedState, 'stopped')
  const label = text(config.label)
  const reading = config.iconDisplayValue
  const iconTextColor = text(config.color, 'var(--hmi-neutral)')
  const isGradColor = isGradientPaint(iconTextColor)
  return (
    <div
      className="flex h-full w-full flex-col items-center gap-1 p-1"
      style={{ color: isGradColor ? paintFallbackColor(iconTextColor) : iconTextColor }}
    >
      {config.iconHideGraphic !== true && (
        <div className="min-h-0 w-full flex-1">
          <IconGraphic {...props} />
        </div>
      )}
      {label && (
        <strong className="max-w-full truncate text-xs" style={isGradColor ? paintToCss(iconTextColor, 'text') : undefined}>
          {label}
        </strong>
      )}
      {showStatus && (
        <span className="text-xs" style={paintToCss(text(config.badgeBackground), 'background')}>
          {text(config.iconResolvedLabel) || (state === 'noData' ? t('widgets.noData') : t(`widgets.states.${state}`))}
        </span>
      )}
      {showValue && (
        <span className="text-xs" style={isGradColor ? paintToCss(iconTextColor, 'text') : undefined}>
          {typeof reading === 'number' ? formatWidgetNumber(reading, config.decimals) : '—'} {text(config.unit, '%')}
        </span>
      )}
    </div>
  )
}
