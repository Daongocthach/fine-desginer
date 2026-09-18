import { PrismaService } from '../../database/prisma.service';
import { ScreensService } from './screens.service';

const screenId = '50000000-0000-4000-8000-000000000001';
const parentId = '50000000-0000-4000-8000-000000000002';
const childId = '50000000-0000-4000-8000-000000000003';

describe('ScreensService', () => {
  it('creates a startup screen and clears the previous startup atomically', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const create = jest.fn().mockImplementation(({ data }) => data);
    const transaction = jest
      .fn()
      .mockImplementation((callback) =>
        callback({ screen: { updateMany, create } }),
      );
    const service = new ScreensService({
      $transaction: transaction,
    } as unknown as PrismaService);

    const result = await service.create({
      projectId: '10000000-0000-4000-8000-000000000001',
      name: '  Startup screen  ',
      description: '  Main screen  ',
      isStartup: true,
      config: { folder: 'Main' },
    });

    expect(updateMany).toHaveBeenCalledWith({
      where: {
        projectId: '10000000-0000-4000-8000-000000000001',
        isStartup: true,
      },
      data: { isStartup: false },
    });
    expect(create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        name: 'Startup screen',
        description: 'Main screen',
        config: { folder: 'Main' },
      }),
    });
    expect(result.name).toBe('Startup screen');
  });

  it('updates a startup screen and excludes it when clearing the old startup', async () => {
    const id = screenId;
    const projectId = '10000000-0000-4000-8000-000000000001';
    const findUniqueOrThrow = jest.fn().mockResolvedValue({ projectId });
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const update = jest
      .fn()
      .mockImplementation(({ data }) => ({ id, ...data }));
    const transaction = jest
      .fn()
      .mockImplementation((callback) =>
        callback({ screen: { findUniqueOrThrow, updateMany, update } }),
      );
    const service = new ScreensService({
      $transaction: transaction,
    } as unknown as PrismaService);

    await service.update(id, { isStartup: true });

    expect(updateMany).toHaveBeenCalledWith({
      where: { projectId, isStartup: true, id: { not: id } },
      data: { isStartup: false },
    });
    expect(update).toHaveBeenCalledWith({
      where: { id },
      data: expect.objectContaining({ isStartup: true }),
    });
  });

  it('saves the complete design atomically and preserves widget hierarchy', async () => {
    const update = jest.fn().mockResolvedValue({ id: screenId });
    const updateMany = jest.fn().mockResolvedValue({ count: 0 });
    const deleteMany = jest.fn().mockResolvedValue({ count: 2 });
    const createMany = jest.fn().mockResolvedValue({ count: 2 });
    const widgetUpdate = jest.fn().mockResolvedValue({});
    const findUniqueOrThrow = jest.fn().mockResolvedValue({
      id: screenId,
      widgets: [],
    });
    const transaction = jest.fn().mockImplementation((callback) =>
      callback({
        screen: {
          findUnique: jest.fn().mockResolvedValue({ projectId: 'project-1' }),
          findUniqueOrThrow,
          update,
          updateMany,
        },
        widgetDefinition: {
          findMany: jest.fn().mockResolvedValue([
            {
              type: 'TEXT',
              defaultWidth: 160,
              defaultHeight: 40,
              defaultConfig: { color: '#fff' },
            },
          ]),
        },
        widget: { deleteMany, createMany, update: widgetUpdate },
      }),
    );
    const service = new ScreensService({
      $transaction: transaction,
    } as unknown as PrismaService);

    await service.saveDesign(screenId, {
      screen: { name: '  Main screen  ' },
      // Child intentionally appears before parent to verify order-independent
      // parent handling.
      widgets: [
        {
          id: childId,
          name: 'Child text',
          type: 'text',
          parentWidgetId: parentId,
          position: { x: 10, y: 20 },
        },
        {
          id: parentId,
          name: 'Parent text',
          type: 'TEXT',
          position: { x: 0, y: 0 },
        },
      ],
    });

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({
      where: { id: screenId },
      data: expect.objectContaining({ name: 'Main screen' }),
    });
    expect(deleteMany).toHaveBeenCalledWith({ where: { screenId } });
    expect(createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          id: childId,
          parentWidgetId: null,
          width: 160,
          height: 40,
          config: { color: '#fff' },
        }),
      ]),
    });
    expect(widgetUpdate).toHaveBeenCalledWith({
      where: { id: childId },
      data: { parentWidgetId: parentId },
    });
  });

  it('rejects a design containing a parent cycle before opening a transaction', async () => {
    const transaction = jest.fn();
    const service = new ScreensService({
      $transaction: transaction,
    } as unknown as PrismaService);

    await expect(
      service.saveDesign(screenId, {
        widgets: [
          {
            id: parentId,
            name: 'Parent',
            type: 'TEXT',
            parentWidgetId: childId,
          },
          {
            id: childId,
            name: 'Child',
            type: 'TEXT',
            parentWidgetId: parentId,
          },
        ],
      }),
    ).rejects.toThrow('Widget hierarchy cannot contain cycles');
    expect(transaction).not.toHaveBeenCalled();
  });
});
