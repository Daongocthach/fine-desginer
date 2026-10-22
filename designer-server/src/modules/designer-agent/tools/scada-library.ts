import { SCADA_SYMBOLS, type ScadaSymbolRow } from './scada-symbols';
import { normalizeText } from './tag-roles';

/** Vietnamese equipment words, without accents, as the English words the library uses. */
const WORDS: Record<string, string> = {
  bom: 'pump',
  may: 'pump',
  dongco: 'motor',
  motor: 'motor',
  bon: 'tank',
  be: 'tank',
  thung: 'tank',
  silo: 'tank',
  van: 'valve',
  ong: 'pipe',
  duong: 'pipe',
  co: 'elbow',
  te: 'tee',
  dongho: 'meter',
  luuluong: 'flow',
  apsuat: 'pressure',
  muc: 'level',
  loc: 'filter',
  cambien: 'sensor',
  maynen: 'compressor',
  quat: 'fan',
  dien: 'electrical',
};

const BY_ID = new Map(SCADA_SYMBOLS.map((row) => [row[0], row]));

export function scadaSymbol(id: string): ScadaSymbolRow | undefined {
  return BY_ID.get(id);
}

function searchText(row: ScadaSymbolRow) {
  return normalizeText(
    `${row[0].replace(/-/g, ' ')} ${row[1]} ${row[2]} ${row[6].join(' ')}`,
  );
}

/**
 * Symbols matching any query word (Vietnamese words included), the 3d
 * library first since it fits dashboards; templates lead their category.
 */
export function searchScadaSymbols(
  query: string | undefined,
  filter: { category?: string; style?: string },
): ScadaSymbolRow[] {
  const raw = query ? normalizeText(query).split(' ').filter(Boolean) : [];
  // Two-word Vietnamese terms ("dong ho") are looked up joined.
  const joined = raw.slice(0, -1).map((word, index) => word + raw[index + 1]);
  const words = [...raw, ...joined].map((word) => WORDS[word] ?? word);
  const styleRank = (row: ScadaSymbolRow) =>
    row[0].startsWith('template-')
      ? 0
      : row[3] === '3d'
        ? 1
        : row[3] === 'flat'
          ? 2
          : 3;
  return SCADA_SYMBOLS.filter(
    (row) =>
      (!filter.category || row[2] === filter.category) &&
      (!filter.style || row[3] === filter.style) &&
      (!words.length || words.some((word) => searchText(row).includes(word))),
  )
    .map((row, index) => ({ row, index }))
    .sort((a, b) => styleRank(a.row) - styleRank(b.row) || a.index - b.index)
    .map(({ row }) => row);
}
