import { useId, useMemo } from 'react'
import type { ScadaStretchSpec } from '../constants/scada-stretch.constants'
import { useScadaSvgSource } from '../hooks/useScadaSvgSource'
import { isScadaLevelEnabled, scadaLevelWindow, supportsScadaLevel } from '../utils/scada-tank-level.utils'
import { isTankBodyLiquidOn, scadaTankBody, tankTitle } from '../utils/scada-tank-body.utils'
import { useWidgetLocale } from '../hooks/useWidgetLocale'
import { ScadaTankLiquid } from './ScadaTankLiquid'
import { ScadaLevelView } from './ScadaLevelView'
import { ScadaPlainImage } from './ScadaPlainImage'
import {
  hasZoneColors,
  readScadaZoneColors,
  renderColoredSymbol,
  renderFillSymbol,
  renderStretchPieces,
  type ScadaSvgSource,
} from '../utils/scada-symbol-render.utils'
import {
  planScadaStretch,
  resolvePipeGeometry,
  isStretchSymbol,
  scadaFillsFrame,
  scadaStretchSpec,
} from '../utils/scada-stretch.utils'
import { scadaSymbol, scadaSymbolUrl } from '../utils/scada-symbols.utils'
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
 * A multi-color SCADA symbol (3D / flat) of an ICON widget. Without any customization it is
 * the plain bundled image; zone colors draw a recolored copy; smart resize draws a pipe whose
 * length changes while thickness and connectors keep their size. The same component draws the
 * designer canvas, preview and runtime.
 */
export function ScadaSymbolView(props: ScadaSymbolViewProps) {
  const { config } = props
  const symbolId = typeof config.symbol === 'string' ? config.symbol : undefined
  const locale = useWidgetLocale()
  const graphic = <ScadaSymbolGraphic {...props} />
  const body = isTankBodyLiquidOn(config) ? scadaTankBody(symbolId) : undefined
  const symbol = scadaSymbol(symbolId)
  const templateTank = symbolId === 'template-water-tank' || symbolId === 'template-raw-water-basin'
  const title = !templateTank && supportsScadaLevel(symbolId) ? tankTitle(config) : ''
  if (!symbol || (!body && !title)) return graphic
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
            fill="#1e293b"
            stroke="#ffffff"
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

function ScadaSymbolGraphic({ config, width, height, alt }: ScadaSymbolViewProps) {
  const symbolId = typeof config.symbol === 'string' ? config.symbol : undefined
  const colors = readScadaZoneColors(config)
  const fill = scadaFillsFrame(config)
  // Tanks with a sight glass move its bar; the others are drawn as they are (the body shows the level).
  if (symbolId && isScadaLevelEnabled(config) && scadaLevelWindow(symbolId)) {
    return <ScadaLevelView symbolId={symbolId} config={config} alt={alt} fill={fill} />
  }
  const spec = isStretchSymbol(config) ? scadaStretchSpec(symbolId) : undefined
  if (spec && symbolId) {
    return (
      <ScadaStretchView
        symbolId={symbolId}
        spec={spec}
        config={config}
        colors={colors}
        width={width}
        height={height}
        alt={alt}
      />
    )
  }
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

/**
 * A one-color P&ID symbol drawn as a mask in the widget color. In a mode that fills the frame
 * the drawing is stretched over the whole box; otherwise it keeps its proportions.
 */
export function ScadaMaskView({
  symbolId,
  color,
  alt,
  fill,
}: {
  symbolId: string | undefined
  color: string
  alt: string
  fill: boolean
}) {
  const source = useScadaSvgSource(fill ? symbolId : undefined)
  const prefix = useIdPrefix()
  const fillUrl = useMemo(() => (source ? renderFillSymbol(source, {}, prefix) : undefined), [source, prefix])
  const plainUrl = scadaSymbolUrl(symbolId)
  const url = fill ? (fillUrl ?? plainUrl) : plainUrl
  if (!url) return <ScadaPlainImage symbolId={symbolId} alt={alt} />
  const mask = `url("${url}") center / ${fill && fillUrl ? '100% 100%' : 'contain'} no-repeat`
  return (
    <div
      role="img"
      aria-label={alt}
      className="h-full w-full"
      style={{ backgroundColor: color, mask, WebkitMask: mask }}
    />
  )
}

interface ScadaStretchViewProps extends ScadaSymbolViewProps {
  symbolId: string
  spec: ScadaStretchSpec
  colors: ScadaZoneColors
}

function ScadaStretchView({ symbolId, spec, config, colors, width, height, alt }: ScadaStretchViewProps) {
  const source = useScadaSvgSource(symbolId)
  const prefix = useIdPrefix()
  const symbol = scadaSymbol(symbolId)
  const thickness = config.pipeThickness
  const capSize = config.pipeCapSize
  const outlineWidth = config.pipeOutlineWidth
  // The frame only seeds missing values; the length is never an input of the pieces, so dragging
  // an end does not rebuild any image.
  const seedWidth = typeof thickness === 'number' && typeof capSize === 'number' ? 0 : width
  const seedHeight = typeof thickness === 'number' && typeof capSize === 'number' ? 0 : height
  const colorKey = JSON.stringify(colors)
  const pieces = useMemo(() => {
    if (!source) return undefined
    const geometry = resolvePipeGeometry(
      spec,
      { pipeThickness: thickness, pipeCapSize: capSize, pipeOutlineWidth: outlineWidth },
      { width: seedWidth, height: seedHeight },
      { width: symbol?.width ?? spec.axisLength, height: symbol?.height ?? spec.axisLength },
    )
    return renderStretchPieces(
      source as ScadaSvgSource,
      spec,
      planScadaStretch(spec, geometry),
      geometry,
      JSON.parse(colorKey) as ScadaZoneColors,
      prefix,
    )
  }, [source, spec, thickness, capSize, outlineWidth, seedWidth, seedHeight, symbol, colorKey, prefix])

  const horizontal = spec.orientation === 'horizontal'
  return (
    <div
      role="img"
      aria-label={alt}
      className={`pointer-events-none flex h-full w-full select-none items-center justify-center ${
        horizontal ? 'flex-row' : 'flex-col'
      }`}
    >
      {pieces?.map((piece) => (
        <img
          key={piece.key}
          src={piece.url}
          alt=""
          draggable={false}
          className="block max-w-none object-fill"
          style={
            horizontal
              ? {
                  height: piece.cross,
                  minWidth: 0,
                  ...(piece.flexible ? { flex: `${piece.grow} 1 0` } : { flex: '0 0 auto', width: piece.length }),
                }
              : {
                  width: piece.cross,
                  minHeight: 0,
                  ...(piece.flexible ? { flex: `${piece.grow} 1 0` } : { flex: '0 0 auto', height: piece.length }),
                }
          }
        />
      ))}
    </div>
  )
}
