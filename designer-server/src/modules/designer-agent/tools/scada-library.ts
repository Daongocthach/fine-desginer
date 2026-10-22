import {
  PIPE_SHAPES,
  SCADA_SYMBOLS,
  type ScadaSymbolRow,
} from './scada-symbols';
import { normalizeText } from './tag-roles';

/** Vietnamese equipment words, without accents, as the English words the library uses. */
const WORDS: Record<string, string> = {
  bom: 'pump',
  maybom: 'pump',
  dongco: 'motor',
  motor: 'motor',
  bon: 'tank',
  be: 'basin',
  thung: 'tank',
  van: 'valve',
  nuoctho: 'raw',
};

/** Query words asking for pipes, which are ICON iconSet "pipe", not symbols. */
const PIPE_WORDS = new Set([
  'ong',
  'pipe',
  'pipes',
  'duongong',
  'elbow',
  'tee',
]);
/** Query words asking for meters, which are ICON iconSet "gauge". */
const GAUGE_WORDS = new Set([
  'dongho',
  'gauge',
  'meter',
  'apsuat',
  'luuluong',
  'pressure',
  'flow',
]);

const BY_ID = new Map(SCADA_SYMBOLS.map((row) => [row[0], row]));

export function scadaSymbol(id: string): ScadaSymbolRow | undefined {
  return BY_ID.get(id);
}

export const SCADA_SYMBOL_IDS = SCADA_SYMBOLS.map((row) => row[0]);

function searchText(row: ScadaSymbolRow) {
  return normalizeText(
    `${row[0].replace(/-/g, ' ')} ${row[1]} ${row[2]} ${row[6].join(' ')}`,
  );
}

function queryWords(query: string | undefined) {
  const raw = query ? normalizeText(query).split(' ').filter(Boolean) : [];
  // Two-word Vietnamese terms ("dong co", "nuoc tho") are looked up joined.
  const joined = raw.slice(0, -1).map((word, index) => word + raw[index + 1]);
  return [...raw, ...joined];
}

/**
 * Template symbols matching any query word (Vietnamese words included), the
 * ones matching the most words first.
 */
export function searchScadaSymbols(
  query: string | undefined,
  filter: { category?: string },
): ScadaSymbolRow[] {
  const words = queryWords(query).map((word) => WORDS[word] ?? word);
  return SCADA_SYMBOLS.filter(
    (row) => !filter.category || row[2] === filter.category,
  )
    .map((row) => ({
      row,
      hits: words.filter((word) => searchText(row).includes(word)).length,
    }))
    .filter(({ hits }) => !words.length || hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .map(({ row }) => row);
}

/** What a query asks for besides symbols: pipes and gauges are other icon sets. */
export function scadaSearchNotes(query: string | undefined) {
  const words = queryWords(query);
  return {
    pipes: words.some((word) => PIPE_WORDS.has(word))
      ? {
          config: '{"iconSet":"pipe","pipeShape":shape}',
          shapes: PIPE_SHAPES,
        }
      : undefined,
    gauge: words.some((word) => GAUGE_WORDS.has(word))
      ? '{"iconSet":"gauge","gaugeStyle":"classic"|"dark"|"industrial"|"semi"|"flat"} with value, min, max, unit'
      : undefined,
  };
}
