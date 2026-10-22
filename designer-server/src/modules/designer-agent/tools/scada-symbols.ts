/**
 * Server copy of the SCADA symbol library
 * (designer-web/src/features/widgets/constants/scada-symbols.constants.ts),
 * so the agent can draw ICON {iconSet: "scada", symbol}. Only the five
 * self-drawn template symbols remain; the third-party libraries (ThingsBoard
 * 3d/flat, FUXA pid) were dropped and old ids are migrated by
 * migrateLegacyScadaSymbol (hmi-core/retired-equipment.ts). Pipes are ICON
 * {iconSet: "pipe", pipeShape} and meters ICON {iconSet: "gauge"}, not
 * symbols. Rows are [id, title, category, style, width, height, tags];
 * scada-symbols.spec.ts checks the ids stay in step with the web list.
 */
export type ScadaSymbolRow = [
  id: string,
  title: string,
  category: string,
  style: string,
  width: number,
  height: number,
  tags: string[],
];

// prettier-ignore
export const SCADA_SYMBOLS: readonly ScadaSymbolRow[] = [
  ['template-motor-pump','Motor pump','pumps','3d',360,210,['pump','motor','bơm']],
  ['template-motor','Electric motor','motors','3d',300,200,['motor','động cơ']],
  ['template-valve','Valve','valves','3d',240,200,['valve','van']],
  ['template-water-tank','Water tank','tanks','3d',280,370,['tank','water','bồn','bồn nước sạch']],
  ['template-raw-water-basin','Raw water basin','tanks','3d',250,260,['basin','raw water','bể','bể nước thô']],
];

/** Shapes of ICON {iconSet: "pipe"}: letters are the connected frame sides (left/right/top/bottom). */
export const PIPE_SHAPES: readonly {
  shape: string;
  kind: string;
  size: string;
}[] = [
  { shape: 'lr', kind: 'horizontal straight', size: '240x32' },
  { shape: 'tb', kind: 'vertical straight', size: '32x240' },
  { shape: 'rb', kind: 'elbow right-bottom', size: '96x96' },
  { shape: 'lb', kind: 'elbow left-bottom', size: '96x96' },
  { shape: 'lt', kind: 'elbow left-top', size: '96x96' },
  { shape: 'rt', kind: 'elbow right-top', size: '96x96' },
  { shape: 'lrb', kind: 'tee down', size: '160x96' },
  { shape: 'lrt', kind: 'tee up', size: '160x96' },
  { shape: 'tbr', kind: 'tee right', size: '96x160' },
  { shape: 'tbl', kind: 'tee left', size: '96x160' },
  { shape: 'lrtb', kind: 'cross', size: '160x160' },
];

export const GAUGE_STYLES = ['classic', 'dark', 'industrial', 'semi', 'flat'];

/** The whole drawing catalog in one prompt line, so the agent needs no search. */
export const SCADA_CATALOG_HINT = [
  `ICON {"iconSet":"scada","symbol":id} symbols (WxH): ${SCADA_SYMBOLS.map(
    (row) => `${row[0]} = ${row[1].toLowerCase()} ${row[4]}x${row[5]}`,
  ).join(', ')}.`,
  `Pipes: ICON {"iconSet":"pipe","pipeShape":s} with s ${PIPE_SHAPES.map(
    (pipe) => `${pipe.shape} (${pipe.kind} ${pipe.size})`,
  ).join(
    ', ',
  )}; ports sit mid-side so same-thickness pipes join end to end; any frame size; optional pipeDiameter (24), pipeColor, flowing (bindable), flowColor.`,
  `Gauges/meters: ICON {"iconSet":"gauge","gaugeStyle":${GAUGE_STYLES.map(
    (style) => `"${style}"`,
  ).join('|')}} with value, min, max, unit.`,
].join(' ');
