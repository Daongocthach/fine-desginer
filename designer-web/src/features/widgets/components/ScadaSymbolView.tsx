import { useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { ScadaStretchSpec } from '../constants/scada-stretch.constants'
import { useScadaSvgSource } from '../hooks/useScadaSvgSource'
import {
  hasZoneColors,
  readScadaZoneColors,
  renderColoredSymbol,
  renderStretchPieces,
  type ScadaSvgSource,
} from '../utils/scada-symbol-render.utils'
import { planScadaStretch, resolvePipeGeometry, isStretchSymbol, scadaStretchSpec } from '../utils/scada-stretch.utils'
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
export function ScadaSymbolView({ config, width, height, alt }: ScadaSymbolViewProps) {
  const symbolId = typeof config.symbol === 'string' ? config.symbol : undefined
  const colors = readScadaZoneColors(config)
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
  if (symbolId && hasZoneColors(colors)) return <ScadaColoredView symbolId={symbolId} colors={colors} alt={alt} />
  return <ScadaPlainImage symbolId={symbolId} alt={alt} />
}

function ScadaPlainImage({ symbolId, alt }: { symbolId: string | undefined; alt: string }) {
  const { t } = useTranslation()
  const url = scadaSymbolUrl(symbolId)
  return url ? (
    <img
      src={url}
      alt={alt}
      draggable={false}
      className="pointer-events-none h-full w-full select-none object-contain"
    />
  ) : (
    <div className="grid h-full w-full place-items-center text-[10px] text-muted-foreground">
      {t('widgets.symbolMissing')}
    </div>
  )
}

function ScadaColoredView({ symbolId, colors, alt }: { symbolId: string; colors: ScadaZoneColors; alt: string }) {
  const source = useScadaSvgSource(symbolId)
  const prefix = useIdPrefix()
  const colorKey = JSON.stringify(colors)
  const url = useMemo(
    () => (source ? renderColoredSymbol(source, JSON.parse(colorKey) as ScadaZoneColors, prefix) : undefined),
    [source, colorKey, prefix],
  )
  // While the file loads (or if it cannot be read) the original image stays visible.
  if (!url) return <ScadaPlainImage symbolId={symbolId} alt={alt} />
  return (
    <img
      src={url}
      alt={alt}
      draggable={false}
      className="pointer-events-none h-full w-full select-none object-contain"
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
