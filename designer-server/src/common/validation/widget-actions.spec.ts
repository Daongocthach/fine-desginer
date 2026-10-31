import { BadRequestException } from '@nestjs/common';
import {
  assertActionReferences,
  normalizeAction,
  sameScriptReference,
  withSortOrder,
} from './widget-actions';

const ASSET = 'd0000000-0000-4000-8000-000000000001';
const OTHER_ASSET = 'd0000000-0000-4000-8000-000000000002';
const TAG = 'e0000000-0000-4000-8000-000000000001';

describe('normalizeAction', () => {
  it('accepts a 3D part click and keeps its part key', () => {
    expect(
      normalizeAction(
        {
          event: 'PART_CLICK',
          action: 'WRITE_TAG',
          target: TAG,
          config: { partKey: '0/2', mode: 'set', value: 1 },
        },
        'widget',
      ),
    ).toMatchObject({
      event: 'PART_CLICK',
      action: 'WRITE_TAG',
      target: TAG,
      config: { partKey: '0/2' },
    });
  });

  it('normalizes names and accepts the event model', () => {
    expect(
      normalizeAction(
        { event: 'click', type: 'navigate', target: ' s1 ' },
        'widget',
      ),
    ).toEqual({
      event: 'CLICK',
      action: 'NAVIGATE_SCREEN',
      target: 's1',
      config: {},
    });
    expect(
      normalizeAction(
        {
          event: 'VALUE_CHANGE',
          action: 'RUN_SCRIPT',
          config: { assetId: ASSET, function: 'f', args: { a: 1 } },
        },
        'widget',
      ).config,
    ).toEqual({
      assetId: ASSET,
      function: 'f',
      args: { a: 1 },
    });
  });

  it.each([
    [{ event: 'HOVER', action: 'NAVIGATE_SCREEN' }, 'widget'],
    [{ event: 'CLICK', action: 'FLY_TO_MOON' }, 'widget'],
    [{ event: 'SCREEN_OPEN', action: 'NAVIGATE_SCREEN' }, 'widget'],
    [
      {
        event: 'CLICK',
        action: 'RUN_SCRIPT',
        config: { assetId: 'x', function: 'f' },
      },
      'widget',
    ],
    [
      {
        event: 'CLICK',
        action: 'RUN_SCRIPT',
        config: { assetId: ASSET, function: 'f()' },
      },
      'widget',
    ],
    [
      {
        event: 'CLICK',
        action: 'RUN_SCRIPT',
        config: { assetId: ASSET, function: 'f', args: [] },
      },
      'widget',
    ],
    [
      {
        event: 'CLICK',
        action: 'RUN_SCRIPT',
        config: { assetId: ASSET, function: 'f', writeTagIds: ['nope'] },
      },
      'widget',
    ],
    [{ event: 'CLICK', action: 'WRITE_TAG' }, 'widget'],
    [
      {
        event: 'TIMER',
        action: 'NAVIGATE_SCREEN',
        target: 's',
        config: { intervalMs: 500 },
      },
      'screen',
    ],
    [
      {
        event: 'VALUE_CHANGE',
        action: 'CLOSE_POPUP',
        config: { debounceMs: -1 },
      },
      'widget',
    ],
    [{ event: 'TAG_CHANGE', action: 'CLOSE_POPUP', config: {} }, 'project'],
  ] as const)('rejects %j (%s)', (action, scope) => {
    expect(() => normalizeAction(action, scope)).toThrow(BadRequestException);
  });

  it('numbers the chain of each event', () => {
    const result = withSortOrder([
      { event: 'CLICK', id: 'a' },
      { event: 'LOAD', id: 'b' },
      { event: 'CLICK', id: 'c', sortOrder: 0 },
      { event: 'CLICK', id: 'd' },
    ]);
    expect(result.map((action) => `${action.id}${action.sortOrder}`)).toEqual([
      'a0',
      'b0',
      'c1',
      'd2',
    ]);
  });
});

describe('assertActionReferences', () => {
  const findAssets = jest.fn();
  const findTags = jest.fn();
  const db = {
    projectCodeAsset: { findMany: findAssets },
    tag: { findMany: findTags },
  } as never;
  const run = (config: Record<string, unknown>, unchanged = false) =>
    assertActionReferences(db, 'project', [
      {
        label: 'Widget A',
        event: 'CLICK',
        action: 'RUN_SCRIPT',
        target: null,
        config,
        unchanged,
      },
    ]);

  beforeEach(() => {
    jest.resetAllMocks();
    // The query is scoped to the project: an asset of another project is never returned.
    findAssets.mockImplementation(
      ({
        where,
      }: {
        where: { id: { in: string[] }; projectId: string; kind: string };
      }) =>
        Promise.resolve(
          where.projectId === 'project' &&
            where.kind === 'SCRIPT' &&
            where.id.in.includes(ASSET)
            ? [
                {
                  id: ASSET,
                  name: 'pumps/start.js',
                  source: 'export const main = (ctx) => ctx',
                },
              ]
            : [],
        ),
    );
    findTags.mockResolvedValue([{ id: TAG, access: 'READ_WRITE' }]);
  });

  it('accepts an exported function of a script of the project', async () => {
    await expect(
      run({ assetId: ASSET, function: 'main', writeTagIds: [TAG] }),
    ).resolves.toBeUndefined();
    expect(findAssets).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { in: [ASSET] }, projectId: 'project', kind: 'SCRIPT' },
      }),
    );
  });

  it('rejects a script of another project (400)', async () => {
    await expect(
      run({ assetId: OTHER_ASSET, function: 'main' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects a function the script does not export (400)', async () => {
    await expect(run({ assetId: ASSET, function: 'missing' })).rejects.toThrow(
      'does not export a function "missing"',
    );
  });

  it('rejects read-only or foreign script tags', async () => {
    findTags.mockResolvedValueOnce([{ id: TAG, access: 'READ' }]);
    await expect(
      run({ assetId: ASSET, function: 'main', writeTagIds: [TAG] }),
    ).rejects.toThrow('read-only');
    findTags.mockResolvedValueOnce([]);
    await expect(
      run({ assetId: ASSET, function: 'main', readTagIds: [TAG] }),
    ).rejects.toThrow('not a tag of this project');
  });

  it('does not block an unchanged action whose function was removed since', async () => {
    await expect(
      run({ assetId: ASSET, function: 'missing' }, true),
    ).resolves.toBeUndefined();
    expect(findAssets).not.toHaveBeenCalled();
  });

  it('compares script references', () => {
    const config = { assetId: ASSET, function: 'main' };
    expect(
      sameScriptReference(
        { action: 'RUN_SCRIPT', config },
        { action: 'RUN_SCRIPT', config: { ...config } },
      ),
    ).toBe(true);
    expect(
      sameScriptReference(
        { action: 'RUN_SCRIPT', config },
        { action: 'RUN_SCRIPT', config: { ...config, function: 'x' } },
      ),
    ).toBe(false);
    expect(
      sameScriptReference({ action: 'RUN_SCRIPT', config }, undefined),
    ).toBe(false);
  });
});
