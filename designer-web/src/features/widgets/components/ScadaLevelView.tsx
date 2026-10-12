import { useEffect, useId, useLayoutEffect, useMemo, useRef } from 'react'
import { useScadaSvgSource } from '../hooks/useScadaSvgSource'
import { hasZoneColors, readScadaZoneColors } from '../utils/scada-symbol-render.utils'
import { applyScadaZoneColors, prefixSvgIds, type ScadaZoneColors, type ScadaZoneInfo } from '../utils/scada-svg.utils'
import {
  SCADA_LIQUID_ATTRIBUTE,
  markScadaLiquid,
  scadaLevelColorValue,
  scadaLevelDuration,
  scadaLevelFraction,
  scadaLevelWindow,
  scadaLiquidHeight,
} from '../utils/scada-tank-level.utils'
import type { WidgetConfig } from '../types'
import { ScadaPlainImage } from './ScadaPlainImage'

interface ScadaLevelViewProps {
  symbolId: string
  config: WidgetConfig
  alt: string
  /** Stretch the drawing over the whole frame instead of keeping its proportions. */
  fill?: boolean
}

/** Ids of one instance only: `useId` is unique per rendered widget. */
function useIdPrefix(): string {
  return `s${useId().replace(/[^a-zA-Z0-9]/g, '')}-`
}

/** Markup of the tank with the zone colors and liquid color applied; the level is set on the DOM. */
function buildLevelMarkup(
  root: SVGSVGElement,
  zones: readonly ScadaZoneInfo[],
  colors: ScadaZoneColors,
  liquidColor: string | undefined,
  prefix: string,
  fill: boolean,
): { markup: string; rectBottom: number } | null {
  const copy = root.cloneNode(true) as SVGSVGElement
  const liquid = markScadaLiquid(copy, liquidColor)
  if (!liquid) return null
  if (hasZoneColors(colors)) applyScadaZoneColors(copy, zones, colors)
  prefixSvgIds(copy, prefix)
  // The drawing fills the widget like an `<img>` with `object-fit: contain`, or is stretched over it.
  if (fill) copy.setAttribute('preserveAspectRatio', 'none')
  copy.setAttribute('width', '100%')
  copy.setAttribute('height', '100%')
  return { markup: new XMLSerializer().serializeToString(copy), rectBottom: liquid.rectBottom }
}

function applyHeight(container: HTMLElement, height: number) {
  for (const rect of container.querySelectorAll(`[${SCADA_LIQUID_ATTRIBUTE}]`))
    rect.setAttribute('height', String(height))
}

/**
 * A SCADA tank whose liquid rises and falls with the level value. The drawing is inlined once;
 * a new level only changes the height of the liquid rects, eased over `scadaLevelMs`, so the
 * image is not rebuilt and the movement is smooth even when the value arrives in steps.
 */
export function ScadaLevelView({ symbolId, config, alt, fill = false }: ScadaLevelViewProps) {
  const source = useScadaSvgSource(symbolId)
  const prefix = useIdPrefix()
  const glass = scadaLevelWindow(symbolId)
  const colorKey = JSON.stringify(readScadaZoneColors(config))
  const liquidColor = scadaLevelColorValue(config)
  const built = useMemo(
    () =>
      source
        ? buildLevelMarkup(
            source.root,
            source.zones,
            JSON.parse(colorKey) as ScadaZoneColors,
            liquidColor,
            prefix,
            fill,
          )
        : null,
    [source, colorKey, liquidColor, prefix, fill],
  )

  const fraction = scadaLevelFraction(config)
  const duration = scadaLevelDuration(config)
  const container = useRef<HTMLDivElement>(null)
  /** Level (0–1) currently drawn, so a new move starts where the liquid is. */
  const shown = useRef(fraction)
  const latest = useRef(fraction)
  useLayoutEffect(() => {
    latest.current = fraction
  })

  // A newly built drawing starts at the current level without moving.
  useLayoutEffect(() => {
    const element = container.current
    if (!element || !built || !glass) return
    shown.current = latest.current
    applyHeight(element, scadaLiquidHeight(glass, built.rectBottom, latest.current))
  }, [built, glass])

  useEffect(() => {
    const element = container.current
    if (!element || !built || !glass || shown.current === fraction) return
    const from = shown.current
    const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    const draw = (level: number) => {
      shown.current = level
      applyHeight(element, scadaLiquidHeight(glass, built.rectBottom, level))
    }
    if (duration <= 0 || reduceMotion) {
      draw(fraction)
      return
    }
    const start = performance.now()
    let frame = 0
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - progress) ** 3
      draw(from + (fraction - from) * eased)
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [fraction, duration, built, glass])

  // While the file loads (or if it has no usable liquid) the plain image stays visible.
  if (!built) return <ScadaPlainImage symbolId={symbolId} alt={alt} />
  return (
    <div
      ref={container}
      role="img"
      aria-label={alt}
      className="pointer-events-none h-full w-full select-none"
      dangerouslySetInnerHTML={{ __html: built.markup }}
    />
  )
}
