import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { scadaSearchNotes, searchScadaSymbols } from './scada-library';
import { SCADA_CATALOG_HINT, SCADA_SYMBOLS } from './scada-symbols';

const WEB_SYMBOLS = join(
  __dirname,
  '../../../../../designer-web/src/features/widgets/constants/scada-symbols.constants.ts',
);

const ids = (query: string, filter = {}) =>
  searchScadaSymbols(query, filter).map((row) => row[0]);

describe('SCADA symbol library', () => {
  (existsSync(WEB_SYMBOLS) ? it : it.skip)(
    'has the same symbols as the web library',
    () => {
      const web = [
        ...readFileSync(WEB_SYMBOLS, 'utf8').matchAll(/\bid: '([^']+)'/g),
      ].map((match) => match[1]);
      expect(SCADA_SYMBOLS.map((row) => row[0]).sort()).toEqual(web.sort());
    },
  );

  it('keeps only the five template symbols', () => {
    expect(SCADA_SYMBOLS.map((row) => row[0])).toEqual([
      'template-motor-pump',
      'template-motor',
      'template-valve',
      'template-water-tank',
      'template-raw-water-basin',
    ]);
  });

  it('finds symbols by Vietnamese words', () => {
    expect(ids('máy bơm')[0]).toBe('template-motor-pump');
    expect(ids('động cơ')[0]).toBe('template-motor');
    expect(ids('van')).toEqual(['template-valve']);
    expect(ids('bể nước thô')[0]).toBe('template-raw-water-basin');
    expect(ids('bồn nước')[0]).toBe('template-water-tank');
    expect(ids('', { category: 'tanks' })).toHaveLength(2);
    expect(ids('')).toHaveLength(5);
  });

  it('points pipe and meter queries at the pipe and gauge icon sets', () => {
    expect(scadaSearchNotes('ống nước').pipes?.shapes).toHaveLength(11);
    expect(scadaSearchNotes('đồng hồ áp suất').gauge).toContain('gauge');
    expect(scadaSearchNotes('động cơ')).toEqual({
      pipes: undefined,
      gauge: undefined,
    });
  });

  it('states the whole catalog in one hint', () => {
    for (const row of SCADA_SYMBOLS)
      expect(SCADA_CATALOG_HINT).toContain(row[0]);
    expect(SCADA_CATALOG_HINT).toContain('"iconSet":"pipe"');
    expect(SCADA_CATALOG_HINT).toContain('lrtb');
    expect(SCADA_CATALOG_HINT).toContain('"iconSet":"gauge"');
  });
});
