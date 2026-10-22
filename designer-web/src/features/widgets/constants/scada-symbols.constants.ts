/**
 * SCADA symbols shipped with the app: equipment drawings made for FINE Designer
 * (src/assets/scada-symbols/template-*.svg). Static colored SVG images drawn
 * with <img>; their color zones can be changed per widget
 * (scada-symbol-zones.constants.ts) and the tanks show a level. Pipes are not
 * symbols: they are flexible pipes (`iconSet: 'pipe'`, flex-pipe.constants.ts).
 *
 * Files are bundled as separate assets, so they add nothing to the JS bundle
 * and load only when shown. Symbols of the retired third-party library are
 * converted on read (see migrateLegacyScadaSymbol).
 */
export const SCADA_SYMBOL_CATEGORIES = ['pumps', 'motors', 'valves', 'tanks'] as const
export type ScadaSymbolCategory = (typeof SCADA_SYMBOL_CATEGORIES)[number]

export interface ScadaSymbol {
  id: string
  /** English name (asset name, not UI text). */
  title: string
  category: ScadaSymbolCategory
  /** viewBox size, used to keep the aspect ratio when inserting or replacing. */
  width: number
  height: number
  tags: readonly string[]
}

export const SCADA_SYMBOLS: readonly ScadaSymbol[] = [
  {
    id: 'template-motor-pump',
    title: 'Motor pump',
    category: 'pumps',
    width: 360,
    height: 210,
    tags: ['pump', 'motor', 'bơm'],
  },
  {
    id: 'template-motor',
    title: 'Electric motor',
    category: 'motors',
    width: 300,
    height: 200,
    tags: ['motor', 'engine', 'động cơ'],
  },
  {
    id: 'template-valve',
    title: 'Valve',
    category: 'valves',
    width: 240,
    height: 200,
    tags: ['valve', 'van'],
  },
  {
    id: 'template-water-tank',
    title: 'Water tank',
    category: 'tanks',
    width: 280,
    height: 370,
    tags: ['tank', 'water', 'bồn', 'bồn nước sạch'],
  },
  {
    id: 'template-raw-water-basin',
    title: 'Raw water basin',
    category: 'tanks',
    width: 250,
    height: 260,
    tags: ['tank', 'basin', 'raw water', 'bể', 'bể nước thô'],
  },
]

export const DEFAULT_SCADA_SYMBOL = 'template-motor-pump'
