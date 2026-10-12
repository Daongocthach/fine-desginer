import { useTranslation } from 'react-i18next'
import { scadaSymbolUrl } from '../utils/scada-symbols.utils'

/** The bundled image of a SCADA symbol, as drawn in the asset. */
export function ScadaPlainImage({ symbolId, alt }: { symbolId: string | undefined; alt: string }) {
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
