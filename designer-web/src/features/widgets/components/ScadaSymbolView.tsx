import { useId, useMemo } from 'react'
import { useScadaSvgSource } from '../hooks/useScadaSvgSource'
import { supportsScadaLevel } from '../utils/scada-tank-level.utils'
import { isTankBodyLiquidOn, scadaTankBody, tankTitle } from '../utils/scada-tank-body.utils'
import { useWidgetLocale } from '../hooks/useWidgetLocale'
import { ScadaTankLiquid } from './ScadaTankLiquid'
import { ScadaPlainImage } from './ScadaPlainImage'
import {
  hasZoneColors,
  readScadaZoneColors,
  renderColoredSymbol,
  renderFillSymbol,
} from '../utils/scada-symbol-render.utils'
import { scadaFillsFrame } from '../utils/scada-resize.utils'
import { scadaSymbol } from '../utils/scada-symbols.utils'
import type { ScadaZoneColors } from '../utils/scada-svg.utils'
import type { WidgetConfig } from '../types'

interface ScadaSymbolViewProps {
  config: WidgetConfig
  width: number
  height: number
  alt: string
}

/** Ids of one instance only: `useId` is unique per rendered widget. */
function useIdPrefix(): string {
  return `s${useId().replace(/[^a-zA-Z0-9]/g, '')}-`
}

/**
 * A SCADA equipment symbol of an ICON widget. Without any customization it is the plain bundled
 * image; zone colors draw a recolored copy. A symbol that no longer exists (the retired library)
 * is a dashed placeholder with its id. The same component draws the designer canvas, preview and
 * runtime.
 */
export function ScadaSymbolView(props: ScadaSymbolViewProps) {
  const { config } = props
  const symbolId = typeof config.symbol === 'string' ? config.symbol : undefined
  const locale = useWidgetLocale()
  const graphic = <ScadaSymbolGraphic {...props} />
  const body = isTankBodyLiquidOn(config) ? scadaTankBody(symbolId) : undefined
  const symbol = scadaSymbol(symbolId)
  if (!symbol) return <MissingScadaSymbol symbolId={symbolId} alt={props.alt} />
  const templateTank = symbolId === 'template-water-tank' || symbolId === 'template-raw-water-basin'
  const title = !templateTank && supportsScadaLevel(symbolId) ? tankTitle(config) : ''
  if (!body && !title) return graphic
  // The liquid of the level fills the tank body, over the drawing.
  return (
    <div className="relative h-full w-full">
      {graphic}
      {title && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
          viewBox={`0 0 ${symbol.width} ${symbol.height}`}
          preserveAspectRatio={scadaFillsFrame(config) ? 'none' : 'xMidYMid meet'}
        >
          <text
            x={symbolId === 'template-raw-water-basin' ? 120 : symbol.width / 2}
            y={
              symbolId === 'template-water-tank'
                ? 62
                : symbolId === 'template-raw-water-basin'
                  ? 32
                  : symbol.height * 0.12
            }
            textAnchor="middle"
            fontSize={Math.min(symbol.width, symbol.height) * 0.05}
            fontWeight={800}
            fill="var(--hmi-text-secondary)"
            stroke="var(--hmi-surface)"
            strokeWidth={Math.min(symbol.width, symbol.height) * 0.004}
            paintOrder="stroke"
          >
            {title}
          </text>
        </svg>
      )}
      {body && (
        <ScadaTankLiquid
          body={body}
          config={config}
          viewWidth={symbol.width}
          viewHeight={symbol.height}
          fill={scadaFillsFrame(config)}
          locale={locale}
        />
      )}
    </div>
  )
}

function ScadaSymbolGraphic({ config, alt }: ScadaSymbolViewProps) {
  const symbolId = typeof config.symbol === 'string' ? config.symbol : undefined
  const colors = readScadaZoneColors(config)
  const fill = scadaFillsFrame(config)
  if (symbolId === 'template-water-tank' || symbolId === 'template-raw-water-basin') {
    return <ScadaColoredView symbolId={symbolId} colors={colors} alt={alt} fill={fill} title={tankTitle(config)} />
  }
  if (symbolId && fill) return <ScadaColoredView symbolId={symbolId} colors={colors} alt={alt} fill />
  if (symbolId && hasZoneColors(colors)) return <ScadaColoredView symbolId={symbolId} colors={colors} alt={alt} />
  return <ScadaPlainImage symbolId={symbolId} alt={alt} />
}

function ScadaColoredView({
  symbolId,
  colors,
  alt,
  fill = false,
  title,
}: {
  symbolId: string
  colors: ScadaZoneColors
  title?: string
  alt: string
  /** Stretch the drawing over the whole frame instead of keeping its proportions. */
  fill?: boolean
}) {
  const source = useScadaSvgSource(symbolId)
  const prefix = useIdPrefix()
  const colorKey = JSON.stringify(colors)
  const url = useMemo(() => {
    if (!source) return undefined
    const zoneColors = JSON.parse(colorKey) as ScadaZoneColors
    let drawing = source
    if (title !== undefined) {
      const root = source.root.cloneNode(true) as SVGSVGElement
      // The equipment title is the direct child text; instrument labels live inside groups.
      const label = [...root.children].find((element) => element.localName === 'text')
      if (label) label.textContent = title
      drawing = { ...source, root }
    }
    return fill ? renderFillSymbol(drawing, zoneColors, prefix) : renderColoredSymbol(drawing, zoneColors, prefix)
  }, [source, colorKey, prefix, fill, title])
  // While the file loads (or if it cannot be read) the original image stays visible.
  if (!url) return <ScadaPlainImage symbolId={symbolId} alt={alt} />
  return (
    <img
      src={url}
      alt={alt}
      draggable={false}
      className={`pointer-events-none h-full w-full select-none ${fill ? 'object-fill' : 'object-contain'}`}
    />
  )
}

/** Placeholder of a symbol id that has no drawing (a symbol of the retired library without a replacement). */
function MissingScadaSymbol({ symbolId, alt }: { symbolId: string | undefined; alt: string }) {
  return (
    <div
      role="img"
      aria-label={alt || symbolId}
      className="flex h-full w-full items-center justify-center overflow-hidden rounded-md border border-dashed border-hmi-neutral bg-hmi-surface-muted/60 p-1 text-center font-mono text-3xs leading-tight text-hmi-text-muted"
    >
      {symbolId ?? '?'}
    </div>
  )
}
