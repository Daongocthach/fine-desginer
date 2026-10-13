import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ActionLike } from '../../hmi-core';
import {
  migrateScriptActions,
  planScriptMigration,
  type ScriptMigrationWidget,
} from './script-migration';

const fixture = JSON.parse(
  readFileSync(
    join(__dirname, '../../hmi-core/script-actions.fixtures.json'),
    'utf8',
  ),
) as {
  widgets: Array<{
    widget: {
      type: string;
      config: Record<string, unknown>;
      actions?: ActionLike[];
    };
  }>;
};

// onClick, onLoad and onChange widgets of the shared fixture.
const widgets: ScriptMigrationWidget[] = fixture.widgets
  .slice(0, 3)
  .map((item, index) => ({
    id: `w${index}`,
    name: `Widget ${index}`,
    screenId: 'screen',
    type: item.widget.type,
    config: item.widget.config,
    actions: item.widget.actions ?? [],
  }));

describe('planScriptMigration', () => {
  let seq = 0;
  const newId = () => `id-${++seq}`;

  it('gives 3 actions with the right events and removes the script keys', () => {
    const changes = planScriptMigration(widgets, newId);
    expect(
      changes.map((change) => change.added.map((action) => action.event)),
    ).toEqual([['CLICK'], ['LOAD'], ['VALUE_CHANGE']]);
    for (const change of changes) {
      expect(
        Object.keys(change.config).some((key) => key.startsWith('script')),
      ).toBe(false);
      expect(change.removedKeys).toEqual([
        'scriptAssetId',
        'scriptFunction',
        'scriptEvent',
      ]);
    }
    // After the onClick widget's WRITE_TAG (sortOrder 0).
    expect(changes[0].added[0].sortOrder).toBe(1);
  });

  it('plans nothing on a second run', () => {
    const changes = planScriptMigration(widgets, newId);
    const migrated = widgets.map((widget, index) => ({
      ...widget,
      config: changes[index].config,
      actions: [...widget.actions, ...changes[index].added],
    }));
    expect(planScriptMigration(migrated, newId)).toEqual([]);
  });
});

describe('migrateScriptActions', () => {
  it('dry run reads but never writes', async () => {
    const db = {
      $queryRaw: jest
        .fn()
        .mockResolvedValue(widgets.map((widget) => ({ id: widget.id }))),
      widget: { findMany: jest.fn().mockResolvedValue(widgets) },
      $transaction: jest.fn(),
    };
    const changes = await migrateScriptActions(db as never, { apply: false });
    expect(changes).toHaveLength(3);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('applies per screen: actions, config, design version and document', async () => {
    const tx = {
      widget: { update: jest.fn() },
      widgetAction: { createMany: jest.fn() },
      screen: {
        update: jest.fn(),
        findUniqueOrThrow: jest
          .fn()
          .mockResolvedValue({
            id: 'screen',
            width: 100,
            height: 100,
            background: null,
            widgets: [],
          }),
      },
      screenDocumentRow: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn(),
      },
    };
    const db = {
      $queryRaw: jest
        .fn()
        .mockResolvedValue(widgets.map((widget) => ({ id: widget.id }))),
      widget: { findMany: jest.fn().mockResolvedValue(widgets) },
      $transaction: jest.fn((run: (client: typeof tx) => Promise<unknown>) =>
        run(tx),
      ),
    };
    await migrateScriptActions(db as never, { apply: true });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.widget.update).toHaveBeenCalledTimes(3);
    expect(tx.widgetAction.createMany).toHaveBeenCalledTimes(3);
    expect(tx.screen.update).toHaveBeenCalledWith({
      where: { id: 'screen' },
      data: { designVersion: { increment: 1 } },
    });
    expect(tx.screenDocumentRow.upsert).toHaveBeenCalled();
  });
});
