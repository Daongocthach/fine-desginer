import { Logger } from '@nestjs/common';
import type {
  DatabaseQueryOutcome,
  DatabaseQueryService,
} from '../../database-connections/query/database-query.service';
import { TagValueStore } from '../tag-value-store.service';
import { ReaderState } from './reader-state';
import { DatabaseQueryDriver } from './database-query.driver';

const config = {
  connectionId: '10000000-0000-4000-8000-000000000001',
  sql: 'SELECT line, temp FROM furnace',
  keyColumn: 'line',
  pollIntervalMs: 5000,
};
const good: DatabaseQueryOutcome = {
  success: true,
  columns: [
    { key: 'line', name: 'line', type: 'string' },
    { key: 'temp', name: 'temp', type: 'number' },
  ],
  rows: [
    { line: 'L/1', temp: '812' },
    { line: 'L2', temp: null },
  ],
  rowCount: 2,
  truncated: false,
  durationMs: 1,
  executedAt: '2026-01-01T00:00:00Z',
};
function setup() {
  const executeForRuntime = jest.fn().mockResolvedValue(good);
  const driver = new DatabaseQueryDriver({
    executeForRuntime,
  } as unknown as DatabaseQueryService);
  const store = new TagValueStore();
  const state = new ReaderState(
    'ds',
    'DATABASE_QUERY',
    config,
    { store, logger: new Logger(), failing: new Set() },
    'project',
  );
  const reader = driver.createReader(state)!;
  return { driver, store, state, reader, executeForRuntime };
}
describe('DatabaseQueryDriver', () => {
  it('accepts quoted identifiers of supported dialects', () => {
    const { driver } = setup();
    expect(
      driver.normalizeConfig('', {
        ...config,
        sql: 'SELECT [update] FROM furnace',
      }).sql,
    ).toBe('SELECT [update] FROM furnace');
    expect(
      driver.normalizeConfig('', {
        ...config,
        sql: 'SELECT `update` FROM furnace',
      }).sql,
    ).toBe('SELECT `update` FROM furnace');
  });
  it('keeps valid cells Good when another watched cell is missing', async () => {
    const { reader } = setup();
    await reader.readMissing(['missing/temp']);
    const values = await reader.readMissing(['L%2F1/temp']);
    expect(values.get('L%2F1/temp')).toMatchObject({
      value: 812,
      quality: 'Good',
    });
  });
  it('validates SQL, UUID, key and clamps polling', () => {
    const { driver } = setup();
    expect(() =>
      driver.normalizeConfig('', { ...config, sql: 'DELETE FROM furnace' }),
    ).toThrow();
    expect(() =>
      driver.normalizeConfig('', { ...config, connectionId: 'bad' }),
    ).toThrow();
    expect(() =>
      driver.normalizeConfig('', { ...config, keyColumn: '' }),
    ).toThrow();
    expect(
      driver.normalizeConfig('', { ...config, pollIntervalMs: 1 })
        .pollIntervalMs,
    ).toBe(1000);
    expect(
      driver.normalizeConfig('', { ...config, pollIntervalMs: 999999 })
        .pollIntervalMs,
    ).toBe(60000);
  });
  it('normalizes encoded keys and rejects ambiguous or malformed addresses', () => {
    const { driver } = setup();
    expect(
      driver.normalizeTag({
        address: 'L%2F1/temp',
        dataType: 'Double',
        access: 'WRITE',
      }),
    ).toMatchObject({
      address: 'L%2F1/temp',
      externalId: 'L%2F1/temp',
      access: 'READ',
    });
    for (const address of ['L/1/temp', '/%', '/'])
      expect(() =>
        driver.normalizeTag({ address, dataType: 'Double' }),
      ).toThrow();
  });
  it('reads one query for all cells, coerces numeric strings and marks null uncertain', async () => {
    const { reader, executeForRuntime } = setup();
    const values = await reader.readMissing(['L%2F1/temp', 'L2/temp']);
    expect(values.get('L%2F1/temp')).toMatchObject({
      value: 812,
      quality: 'Good',
    });
    expect(values.get('L2/temp')).toMatchObject({
      value: null,
      quality: 'Uncertain',
    });
    expect(executeForRuntime).toHaveBeenCalledTimes(1);
    expect(executeForRuntime).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: 'project', maxRows: 500 }),
    );
  });
  it('keeps previous values on missing rows, marks missing cells Bad without failing the datasource', async () => {
    const { reader, executeForRuntime, store } = setup();
    await reader.readMissing(['L%2F1/temp']);
    executeForRuntime.mockResolvedValue({ ...good, rows: [] });
    expect(
      (await reader.readMissing(['L%2F1/temp'])).get('L%2F1/temp'),
    ).toMatchObject({ value: 812, quality: 'Bad' });
    expect((await store.errors(['ds'])).get('ds')).toBeUndefined();
    executeForRuntime.mockResolvedValue(good);
    expect(
      (await reader.readMissing(['L2/unknown'])).get('L2/unknown')?.quality,
    ).toBe('Bad');
    expect((await store.errors(['ds'])).get('ds')).toBeUndefined();
  });
  it.each([
    { ...good, success: false, message: 'Query timeout' },
    { ...good, truncated: true },
  ])(
    'marks all watched keys Bad on query failure or truncation',
    async (outcome) => {
      const { reader, executeForRuntime } = setup();
      executeForRuntime.mockResolvedValue(outcome);
      const values = await reader.readMissing(['L%2F1/temp', 'L2/temp']);
      expect(
        [...values.values()].every((value) => value.quality === 'Bad'),
      ).toBe(true);
    },
  );
  it('only polls when due and never overlaps direct reads with polling', async () => {
    const { reader, executeForRuntime } = setup();
    await reader.cycle([], 0);
    expect(executeForRuntime).not.toHaveBeenCalled();
    await reader.cycle(['L2/temp'], 0);
    await reader.cycle(['L2/temp'], 4999);
    expect(executeForRuntime).toHaveBeenCalledTimes(1);
    let resolve!: (value: DatabaseQueryOutcome) => void;
    executeForRuntime.mockReturnValue(
      new Promise<DatabaseQueryOutcome>((done) => {
        resolve = done;
      }),
    );
    const cycle = reader.cycle(['L2/temp'], 5000);
    const direct = reader.readMissing(['L%2F1/temp']);
    expect(executeForRuntime).toHaveBeenCalledTimes(2);
    resolve(good);
    await Promise.all([cycle, direct]);
  });
});
