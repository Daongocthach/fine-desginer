import { TagValueStore } from './tag-value-store.service';
import { TAG_CHANGE_LOG_LENGTH } from './tag-values.constants';

const reading = (value: unknown) => ({
  value,
  quality: 'Good',
  timestamp: '2026-10-23T00:00:00.000Z',
  readAt: 1,
});

describe('TagValueStore', () => {
  afterEach(() => jest.restoreAllMocks());

  it('serves written values of watched nodes', async () => {
    const store = new TagValueStore();
    await store.write('ds', new Map([['a', reading(1)]]));
    const watched = await store.watch('ds', ['a', 'b'], 1_000);
    expect(watched.values.get('a')).toEqual(reading(1));
    expect(watched.values.has('b')).toBe(false);
    await expect(store.activeDatasources(1_000)).resolves.toEqual(['ds']);
  });

  it('forgets nodes and datasources nobody requested since', async () => {
    const store = new TagValueStore();
    await store.touch('ds', ['a'], 1_000);
    await store.touch('ds', ['b'], 2_000);
    await expect(store.demanded('ds', 1_500)).resolves.toEqual(['b']);
    await expect(store.activeDatasources(3_000)).resolves.toEqual([]);
    await expect(store.demanded('ds', 0)).resolves.toEqual([]);
  });

  it('reports changes after a cursor, coalesced per node', async () => {
    const store = new TagValueStore();
    const start = await store.cursor('ds');
    await store.write('ds', new Map([['a', reading(1)]]));
    await store.write('ds', new Map([['a', reading(2)]]));
    const result = await store.changesSince('ds', start);
    expect(result.gap).toBe(false);
    expect([...result.changes]).toEqual([['a', reading(2)]]);
    await expect(store.changesSince('ds', result.cursor)).resolves.toEqual({
      cursor: result.cursor,
      changes: new Map(),
      gap: false,
    });
  });

  it('reports a gap when the change log was trimmed past the cursor', async () => {
    const store = new TagValueStore();
    const start = await store.cursor('ds');
    for (let i = 0; i <= TAG_CHANGE_LOG_LENGTH; i++)
      await store.write('ds', new Map([['a', reading(i)]]));
    await expect(store.changesSince('ds', start)).resolves.toMatchObject({
      gap: true,
    });
    await expect(store.changesSince('ds', 'unknown')).resolves.toMatchObject({
      gap: true,
    });
  });

  it('keeps a read error until it expires or a value is written', async () => {
    let now = 1_000;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
    const store = new TagValueStore();
    await store.setError('ds', 'timeout', 500);
    await expect(store.errors(['ds'])).resolves.toEqual(
      new Map([['ds', 'timeout']]),
    );
    now = 1_600;
    await expect(store.errors(['ds'])).resolves.toEqual(new Map());

    await store.setError('ds', 'timeout', 500);
    await store.write('ds', new Map([['a', reading(1)]]));
    await expect(store.errors(['ds'])).resolves.toEqual(new Map());
  });
});
