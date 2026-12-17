import { Prisma } from '@prisma/client';
import { convertLegacyScreen } from '../../hmi-core';
import { projectDocument, projectedActions } from './document-projection';
import { projectedBindings } from './document-bindings';

const screenId = '50000000-0000-4000-8000-000000000001';
const parentId = '50000000-0000-4000-8000-000000000002';
const childId = '50000000-0000-4000-8000-000000000003';
const tagId = '50000000-0000-4000-8000-000000000004';
const bindingId = '50000000-0000-4000-8000-000000000005';
const actionId = '50000000-0000-4000-8000-000000000006';

function design() {
  return convertLegacyScreen({ id: screenId, width: 1280, height: 720 }, [
    {
      id: parentId,
      type: 'PANEL',
      x: 100,
      y: 50,
      width: 400,
      height: 300,
      config: { title: 'Panel', borderColor: '#123456' },
    },
    {
      id: childId,
      type: 'TEXT',
      parentWidgetId: parentId,
      x: 120,
      y: 80,
      width: 160,
      height: 40,
      zIndex: 7,
      config: { text: 'Temperature', color: '#fff' },
      bindings: [
        {
          id: bindingId,
          tagId,
          property: 'value',
          config: { multiplier: 2, custom: true },
        },
        { tagId, property: 'cells.0.value', config: { decimals: 3 } },
      ],
      actions: [
        {
          id: actionId,
          event: 'VALUE_CHANGE',
          action: 'RUN_SCRIPT',
          config: { scriptAssetId: 'script', scriptFunction: 'run' },
          sortOrder: 3,
        },
      ],
    },
  ]).document;
}

describe('document-derived widget rows', () => {
  it('preserves bindings that need legacy metadata and non-click script actions', () => {
    const node = design().nodes[childId];
    expect(projectedBindings(node)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: bindingId,
          tagId,
          property: 'value',
          config: { multiplier: 2, custom: true },
        }),
        expect.objectContaining({
          tagId,
          property: 'cells.0.value',
          config: { decimals: 3 },
        }),
      ]),
    );
    expect(projectedActions(node)).toEqual([
      expect.objectContaining({
        id: actionId,
        event: 'VALUE_CHANGE',
        action: 'RUN_SCRIPT',
        sortOrder: 3,
      }),
    ]);
  });

  it('updates surviving rows without cascading their translations and deletes only removed rows', async () => {
    const next = design();
    const staleId = '50000000-0000-4000-8000-000000000007';
    const tx = {
      widget: {
        findMany: jest.fn().mockResolvedValue([
          { id: childId, config: {} },
          { id: staleId, config: {} },
        ]),
        deleteMany: jest.fn(),
        createMany: jest.fn(),
        update: jest.fn(),
      },
      widgetDefinition: {
        findMany: jest
          .fn()
          .mockResolvedValue([{ type: 'TEXT' }, { type: 'PANEL' }]),
      },
      tag: { findMany: jest.fn().mockResolvedValue([{ id: tagId }]) },
      widgetBinding: { deleteMany: jest.fn(), createMany: jest.fn() },
      widgetAction: { deleteMany: jest.fn(), createMany: jest.fn() },
    };
    await projectDocument(
      tx as unknown as Prisma.TransactionClient,
      'project',
      screenId,
      undefined,
      next,
      [],
      { syncTranslations: false },
    );
    expect(tx.widget.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: [staleId] } },
    });
    expect(tx.widget.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          id: parentId,
          type: 'PANEL',
          config: { title: 'Panel', borderColor: '#123456' },
        }),
      ],
    });
    expect(tx.widget.update).toHaveBeenCalledWith({
      where: { id: childId },
      data: expect.objectContaining({
        type: 'TEXT',
        x: 120,
        y: 80,
        zIndex: 7,
        config: { text: 'Temperature', color: '#fff' },
      }),
    });
    expect(tx.widget.update).toHaveBeenCalledWith({
      where: { id: childId },
      data: { parentWidgetId: parentId },
    });
    expect(tx.widgetAction.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          id: actionId,
          action: 'RUN_SCRIPT',
          sortOrder: 3,
        }),
      ],
    });
    const moved = structuredClone(next);
    const parent = moved.nodes[parentId];
    if (parent.placement.kind !== 'free')
      throw new Error('Expected free placement');
    parent.placement.x += 20;
    tx.widget.findMany.mockResolvedValue([
      { id: parentId, config: {} },
      { id: childId, config: {} },
    ]);
    tx.widget.update.mockClear();
    await projectDocument(
      tx as unknown as Prisma.TransactionClient,
      'project',
      screenId,
      next,
      moved,
      [],
      { syncTranslations: false },
    );
    expect(tx.widget.update).toHaveBeenCalledWith({
      where: { id: childId },
      data: expect.objectContaining({ x: 140, y: 80 }),
    });
    tx.widget.update.mockClear();
    await projectDocument(
      tx as unknown as Prisma.TransactionClient,
      'project',
      screenId,
      moved,
      { ...moved, revision: moved.revision + 1 },
      [],
      { syncTranslations: false },
    );
    expect(tx.widget.update).not.toHaveBeenCalled();
  });

  it('round-trips FOCUS_3D actions on CLICK and PART_CLICK through projection', () => {
    const modelId = '50000000-0000-4000-8000-000000000010';
    const doc = convertLegacyScreen({ id: screenId, width: 1280, height: 720 }, [
      {
        id: modelId,
        type: 'MODEL_3D',
        x: 0,
        y: 0,
        width: 800,
        height: 500,
        config: {},
        actions: [
          {
            id: actionId,
            event: 'CLICK',
            action: 'FOCUS_3D',
            target: modelId,
            config: { view: 'home', duration: 600 },
            sortOrder: 0,
          },
          {
            event: 'PART_CLICK',
            action: 'FOCUS_3D',
            target: modelId,
            config: { partKey: '442/0/1' },
            sortOrder: 0,
          },
        ],
      },
    ]).document;
    const node = doc.nodes[modelId];
    expect(node.actions?.[0]).toMatchObject({
      type: 'focus3d',
      target: modelId,
      config: { view: 'home', duration: 600 },
    });
    expect(projectedActions(node)).toEqual([
      expect.objectContaining({
        id: actionId,
        event: 'CLICK',
        action: 'FOCUS_3D',
        target: modelId,
        config: { view: 'home', duration: 600 },
      }),
      expect.objectContaining({
        event: 'PART_CLICK',
        action: 'FOCUS_3D',
        target: modelId,
        config: { partKey: '442/0/1' },
      }),
    ]);
  });
});
