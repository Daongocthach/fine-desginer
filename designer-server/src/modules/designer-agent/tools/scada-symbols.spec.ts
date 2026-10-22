import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { searchScadaSymbols } from './scada-library';
import { SCADA_SYMBOLS } from './scada-symbols';

const WEB_SYMBOLS = join(
  __dirname,
  '../../../../../designer-web/src/features/widgets/constants/scada-symbols.constants.ts',
);

describe('SCADA symbol library', () => {
  (existsSync(WEB_SYMBOLS) ? it : it.skip)(
    'has the same symbols as the web library',
    () => {
      const ids = [
        ...readFileSync(WEB_SYMBOLS, 'utf8').matchAll(/\bid: '([^']+)'/g),
      ].map((match) => match[1]);
      expect(SCADA_SYMBOLS.map((row) => row[0])).toEqual(ids);
    },
  );

  it('finds symbols by Vietnamese words, templates and 3d first', () => {
    const pumps = searchScadaSymbols('máy bơm', {}).map((row) => row[0]);
    expect(pumps[0]).toBe('template-motor-pump');
    expect(pumps).toContain('centrifugal-pump');
    expect(searchScadaSymbols('bể', {})[0][0]).toBe('template-water-tank');
    expect(
      searchScadaSymbols('ống', { style: '3d' }).map((row) => row[0]),
    ).toContain('horizontal-pipe');
    expect(searchScadaSymbols('đồng hồ áp suất', {}).length).toBeGreaterThan(0);
  });
});
