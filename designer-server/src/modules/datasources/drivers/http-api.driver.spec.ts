import { Logger } from '@nestjs/common';
import type {
  HttpApiClient,
  HttpApiOutcome,
} from '../http-api/http-api.client';
import { TagValueStore } from '../tag-value-store.service';
import { ReaderState } from './reader-state';
import { HttpApiDriver } from './http-api.driver';

const config = {
  url: 'https://factory.local/api',
  rowsPath: 'data',
  keyColumn: 'line',
  pollIntervalMs: 5000,
};
const good: HttpApiOutcome = {
  success: true,
  columns: [
    { key: 'line', type: 'string' },
    { key: 'temp', type: 'number' },
  ],
  rows: [
    { line: 'L/1', temp: '812' },
    { line: 'L2', temp: null },
  ],
  truncated: false,
};
function setup() {
  const execute = jest.fn().mockResolvedValue(good);
  const driver = new HttpApiDriver({
    execute,
  } as unknown as HttpApiClient);
  const store = new TagValueStore();
  const state = new ReaderState(
    'ds',
    'HTTP_API',
    config,
    { store, logger: new Logger(), failing: new Set() },
    'project',
  );
  const reader = driver.createReader(state)!;
  return { driver, store, state, reader, execute };
}
describe('HttpApiDriver', () => {
  it('keeps valid cells Good when another watched cell is missing', async () => {
    const { reader } = setup();
    await reader.readMissing(['missing/temp']);
    const values = await reader.readMissing(['L%2F1/temp']);
    expect(values.get('L%2F1/temp')).toMatchObject({
      value: 812,
      quality: 'Good',
    });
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
    const { reader, execute } = setup();
    const values = await reader.readMissing(['L%2F1/temp', 'L2/temp']);
    expect(values.get('L%2F1/temp')).toMatchObject({
      value: 812,
      quality: 'Good',
    });
    expect(values.get('L2/temp')).toMatchObject({
      value: null,
      quality: 'Uncertain',
    });
    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({ url: config.url }),
      {},
    );
  });
  it('keeps previous values on missing rows, marks missing cells Bad without failing the datasource', async () => {
    const { reader, execute, store } = setup();
    await reader.readMissing(['L%2F1/temp']);
    execute.mockResolvedValue({ ...good, rows: [] });
    expect(
      (await reader.readMissing(['L%2F1/temp'])).get('L%2F1/temp'),
    ).toMatchObject({ value: 812, quality: 'Bad' });
    expect((await store.errors(['ds'])).get('ds')).toBeUndefined();
    execute.mockResolvedValue(good);
    expect(
      (await reader.readMissing(['L2/unknown'])).get('L2/unknown')?.quality,
    ).toBe('Bad');
    expect((await store.errors(['ds'])).get('ds')).toBeUndefined();
  });
  it.each([
    { ...good, success: false, message: 'request timeout' },
    { ...good, truncated: true },
  ])(
    'marks all watched keys Bad on query failure or truncation',
    async (outcome) => {
      const { reader, execute } = setup();
      execute.mockResolvedValue(outcome);
      const values = await reader.readMissing(['L%2F1/temp', 'L2/temp']);
      expect(
        [...values.values()].every((value) => value.quality === 'Bad'),
      ).toBe(true);
    },
  );
  it('only polls when due and never overlaps direct reads with polling', async () => {
    const { reader, execute } = setup();
    await reader.cycle([], 0);
    expect(execute).not.toHaveBeenCalled();
    await reader.cycle(['L2/temp'], 0);
    await reader.cycle(['L2/temp'], 4999);
    expect(execute).toHaveBeenCalledTimes(1);
    let resolve!: (value: HttpApiOutcome) => void;
    execute.mockReturnValue(
      new Promise<HttpApiOutcome>((done) => {
        resolve = done;
      }),
    );
    const cycle = reader.cycle(['L2/temp'], 5000);
    const direct = reader.readMissing(['L%2F1/temp']);
    expect(execute).toHaveBeenCalledTimes(2);
    resolve(good);
    await Promise.all([cycle, direct]);
  });
});

it('reads one row without a key and chooses the first duplicate key', async () => {
  const { driver } = setup();
  const execute = jest.fn().mockResolvedValue({
    ...good,
    rows: [
      { line: 'L2', temp: 1 },
      { line: 'L2', temp: 2 },
    ],
  });
  const store = new TagValueStore();
  const state = new ReaderState(
    'single',
    'HTTP_API',
    { ...config, keyColumn: null },
    { store, logger: new Logger(), failing: new Set() },
  );
  const single = new HttpApiDriver({
    execute,
  } as unknown as HttpApiClient).createReader(state);
  expect((await single.readMissing(['/temp'])).get('/temp')).toMatchObject({
    value: 1,
    quality: 'Good',
  });
  expect(
    driver.normalizeTag({ address: '/temp', dataType: 'Double' }),
  ).toMatchObject({ address: '/temp', access: 'READ' });
  const keyed = new HttpApiDriver({
    execute,
  } as unknown as HttpApiClient).createReader(
    new ReaderState('keyed', 'HTTP_API', config, {
      store,
      logger: new Logger(),
      failing: new Set(),
    }),
  );
  expect((await keyed.readMissing(['L2/temp'])).get('L2/temp')).toMatchObject({
    value: 1,
    quality: 'Good',
  });
});
it('tests the API once and reports connection failure safely', async () => {
  const { driver, execute } = setup();
  const datasource = {
    id: 'ds',
    name: 'api',
    type: 'HTTP_API',
    config,
    _count: { tags: 2 },
  };
  expect(await driver.test(datasource)).toMatchObject({
    connected: true,
    supported: true,
  });
  expect(execute).toHaveBeenCalledTimes(1);
  execute.mockResolvedValue({ ...good, success: false, message: 'HTTP 503' });
  expect(await driver.test(datasource)).toMatchObject({
    connected: false,
    message: 'HTTP 503',
  });
});

describe('HttpApiDriver methods', () => {
  it.each(['PUT', 'DELETE'])(
    'refuses %s for tags without calling the API',
    async (method) => {
      const execute = jest.fn();
      const driver = new HttpApiDriver({
        execute,
      } as unknown as HttpApiClient);
      const state = new ReaderState(
        'ds',
        'HTTP_API',
        { ...config, method, body: '{}' },
        {
          store: new TagValueStore(),
          logger: new Logger(),
          failing: new Set(),
        },
        'project',
      );
      const reader = driver.createReader(state)!;
      const values = await reader.readMissing(['L%2F1/temp']);
      expect(values.get('L%2F1/temp')).toMatchObject({ quality: 'Bad' });
      expect(execute).not.toHaveBeenCalled();

      await expect(
        driver.test({
          id: 'ds',
          name: 'api',
          config: { url: 'https://factory.local/api', method },
          _count: { tags: 0 },
        } as never),
      ).resolves.toMatchObject({
        connected: false,
        message: 'Method not supported for tags',
      });
      expect(execute).not.toHaveBeenCalled();
    },
  );
  it('still reads GET and POST tags through execute', async () => {
    const { driver, execute } = setup();
    expect(
      driver.normalizeConfig('', { url: 'https://factory.local/api' }).method,
    ).toBe('GET');
    await driver.test({
      id: 'ds',
      name: 'api',
      config: { url: 'https://factory.local/api', method: 'POST' },
      _count: { tags: 0 },
    } as never);
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({ method: 'POST' }),
      {},
    );
  });
});

describe('HttpApiDriver bearer auth', () => {
  const bearerConfig = {
    ...config,
    auth: { type: 'bearer', variable: 'api_token', loginFunction: 'login' },
  };
  const tagState = (projectId?: string) =>
    new ReaderState(
      'ds',
      'HTTP_API',
      bearerConfig,
      { store: new TagValueStore(), logger: new Logger(), failing: new Set() },
      projectId,
    );

  it('sends the Bearer token of the project variable when the project is known', async () => {
    const execute = jest.fn().mockResolvedValue(good);
    const tokens = { read: jest.fn().mockResolvedValue('tok') };
    const driver = new HttpApiDriver(
      { execute } as unknown as HttpApiClient,
      tokens,
    );
    const reader = driver.createReader(tagState('project'))!;

    await reader.readMissing(['L%2F1/temp']);

    expect(tokens.read).toHaveBeenCalledWith('project', 'api_token');
    expect(execute.mock.calls[0][1]).toEqual({ Authorization: 'Bearer tok' });
  });

  it('sends no header and never logs in when the token is empty', async () => {
    const execute = jest.fn().mockResolvedValue(good);
    const tokens = { read: jest.fn().mockResolvedValue(null) };
    const driver = new HttpApiDriver(
      { execute } as unknown as HttpApiClient,
      tokens,
    );
    const reader = driver.createReader(tagState('project'))!;

    await reader.readMissing(['L%2F1/temp']);

    expect(execute.mock.calls[0][1]).toEqual({});
  });
});
