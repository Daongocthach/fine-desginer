import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma.service';
import {
  coerceVariableValue,
  VARIABLE_NAME_PATTERN,
  VARIABLE_VALUE_MAX_BYTES,
  VariableValueError,
} from './internal-variable';
import { InternalVariableStore } from './internal-variable-store.service';

describe('coerceVariableValue', () => {
  it('accepts null for every type (reset)', () => {
    for (const type of ['NUMBER', 'STRING', 'BOOLEAN', 'JSON'])
      expect(coerceVariableValue(type, null)).toBeNull();
  });

  it('converts values to the variable type', () => {
    expect(coerceVariableValue('NUMBER', '12.5')).toBe(12.5);
    expect(coerceVariableValue('number', 3)).toBe(3);
    expect(coerceVariableValue('BOOLEAN', 'true')).toBe(true);
    expect(coerceVariableValue('BOOLEAN', 0)).toBe(false);
    expect(coerceVariableValue('STRING', 7)).toBe('7');
    const json = { temp: 31, list: [1, 2], nested: { ok: true } };
    expect(coerceVariableValue('JSON', json)).toEqual(json);
    expect(coerceVariableValue('JSON', [1, 'a'])).toEqual([1, 'a']);
  });

  it('rejects values that do not fit', () => {
    expect(() => coerceVariableValue('NUMBER', 'abc')).toThrow(
      VariableValueError,
    );
    expect(() => coerceVariableValue('NUMBER', '')).toThrow(VariableValueError);
    expect(() => coerceVariableValue('BOOLEAN', 'maybe')).toThrow(
      VariableValueError,
    );
    expect(() => coerceVariableValue('STRING', { a: 1 })).toThrow(
      VariableValueError,
    );
    expect(() => coerceVariableValue('NUMBER', undefined)).toThrow(
      VariableValueError,
    );
    expect(() =>
      coerceVariableValue('JSON', 'x'.repeat(VARIABLE_VALUE_MAX_BYTES + 1)),
    ).toThrow(VariableValueError);
  });

  it('accepts names usable as script keys', () => {
    for (const name of ['weather', '_tmp', 'Line1.speed', 'nhiệtĐộ'])
      expect(VARIABLE_NAME_PATTERN.test(name)).toBe(true);
    for (const name of ['1abc', 'a b', 'a-b', ''])
      expect(VARIABLE_NAME_PATTERN.test(name)).toBe(false);
  });
});

/** internal_variable_values stand-in: rows by tag ID. */
function fakePrisma() {
  const rows = new Map<string, Record<string, any>>();
  const table = {
    findMany: jest.fn(({ where }: { where: { datasourceId: string } }) =>
      Promise.resolve(
        [...rows.values()].filter(
          (row) => row.datasourceId === where.datasourceId,
        ),
      ),
    ),
    upsert: jest.fn(
      ({
        where,
        create,
        update,
      }: {
        where: { tagId: string };
        create: Record<string, any>;
        update: Record<string, any>;
      }) => {
        const next = rows.has(where.tagId)
          ? { ...rows.get(where.tagId), ...update }
          : create;
        // Prisma.DbNull is stored as SQL NULL and read back as null.
        const row = {
          ...next,
          value: next.value === Prisma.DbNull ? null : next.value,
        };
        rows.set(where.tagId, row);
        return Promise.resolve(row);
      },
    ),
    deleteMany: jest.fn(
      ({
        where,
      }: {
        where: { tagId?: { in: string[] }; datasourceId?: string };
      }) => {
        for (const [tagId, row] of rows)
          if (
            where.tagId?.in.includes(tagId) ||
            row.datasourceId === where.datasourceId
          )
            rows.delete(tagId);
        return Promise.resolve({ count: 0 });
      },
    ),
  };
  return {
    rows,
    table,
    prisma: { internalVariableValue: table } as unknown as PrismaService,
  };
}

describe('InternalVariableStore', () => {
  const value = {
    value: { a: 1 },
    quality: 'Good',
    timestamp: '2026-10-23T01:02:03.456Z',
    readAt: 1_700_000_000_000,
  };

  it('stores values in the database until removed or cleared', async () => {
    const { prisma, rows } = fakePrisma();
    const store = new InternalVariableStore(prisma);
    await store.write('ds', 'iv|1', value);
    expect(rows.get('1')).toMatchObject({
      datasourceId: 'ds',
      quality: 'Good',
    });
    expect((await store.read('ds', ['iv|1', 'iv|2'])).get('iv|1')).toEqual(
      value,
    );
    expect((await store.read('ds', ['iv|2'])).size).toBe(0);
    await store.remove('ds', ['iv|1']);
    expect(rows.has('1')).toBe(false);
    expect((await store.read('ds', ['iv|1'])).size).toBe(0);
    await store.write('ds', 'iv|3', value);
    await store.clear('ds');
    expect(rows.size).toBe(0);
    expect((await store.read('ds', ['iv|3'])).size).toBe(0);
  });

  it('reads values stored before a restart', async () => {
    const { prisma, table } = fakePrisma();
    await new InternalVariableStore(prisma).write('ds', 'iv|1', value);
    await new InternalVariableStore(prisma).write('ds', 'iv|2', {
      ...value,
      value: null,
    });

    const restarted = new InternalVariableStore(prisma);
    const values = await restarted.read('ds', ['iv|1', 'iv|2']);
    expect(values.get('iv|1')).toEqual(value);
    expect(values.get('iv|2')).toEqual({ ...value, value: null });
    // Loaded once, then served from memory.
    table.findMany.mockClear();
    await restarted.read('ds', ['iv|1']);
    expect(table.findMany).not.toHaveBeenCalled();
  });
});
