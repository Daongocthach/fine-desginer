import { PrismaService } from '../../database/prisma.service';
import { ConflictException } from '@nestjs/common';
import { DESIGN_VERSION_CONFLICT, ScreensService } from './screens.service';
import { ScreenDesignEvents } from './screen-design-events.service';

const screenId = '50000000-0000-4000-8000-000000000001';
const parentId = '50000000-0000-4000-8000-000000000002';
const childId = '50000000-0000-4000-8000-000000000003';

/** Screen document written by saveDesign for the document editor (see syncDocumentFromWidgets). */
const documentRow = {
  findUnique: jest.fn().mockResolvedValue(null),
  upsert: jest.fn().mockResolvedValue({}),
  create: jest.fn().mockResolvedValue({}),
  updateMany: jest.fn().mockResolvedValue({ count: 1 }),
};

describe('ScreensService', () => {
  it('creates a startup screen and clears the previous startup atomically', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const create = jest.fn().mockImplementation(({ data }) => data);
    const findProject = jest.fn().mockResolvedValue({
      screenWidth: 1366,
      screenHeight: 768,
    });
    const transaction = jest.fn().mockImplementation((callback) =>
      callback({
        widgetBinding: { deleteMany: jest.fn(), createMany: jest.fn() },
        widgetAction: { deleteMany: jest.fn(), createMany: jest.fn() },
        project: { findUniqueOrThrow: findProject },
        screen: {
          updateMany,
          create,
          findFirst: jest.fn().mockResolvedValue(null),
        },
      }),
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
        width: 1366,
        height: 768,
      }),
    });
    expect(result.name).toBe('Startup screen');
  });

  it('updates a startup screen and excludes it when clearing the old startup', async () => {
    const id = screenId;
    const projectId = '10000000-0000-4000-8000-000000000001';
    const findUniqueOrThrow = jest.fn().mockResolvedValue({
      projectId,
      type: 'PAGE',
      isStartup: false,
      project: { screenWidth: 1920, screenHeight: 1080 },
    });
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

  it('rejects deleting the last screen in a project', async () => {
    const deleteScreen = jest.fn();
    const transaction = jest.fn().mockImplementation((callback) =>
      callback({
        widgetBinding: { deleteMany: jest.fn(), createMany: jest.fn() },
        widgetAction: { deleteMany: jest.fn(), createMany: jest.fn() },
        screenDocumentRow: documentRow,
        screen: {
          findUniqueOrThrow: jest.fn().mockResolvedValue({
            projectId: 'project-1',
            isStartup: true,
          }),
          count: jest.fn().mockResolvedValue(1),
          delete: deleteScreen,
        },
      }),
    );
    const service = new ScreensService({
      $transaction: transaction,
    } as unknown as PrismaService);

    await expect(service.remove(screenId)).rejects.toThrow(
      'A project must have at least one screen',
    );
    expect(deleteScreen).not.toHaveBeenCalled();
  });

  it('promotes another screen before deleting the startup screen', async () => {
    const replacementId = '50000000-0000-4000-8000-000000000004';
    const update = jest.fn().mockResolvedValue({ id: replacementId });
    const deleteScreen = jest.fn().mockResolvedValue({ id: screenId });
    const transaction = jest.fn().mockImplementation((callback) =>
      callback({
        widgetBinding: { deleteMany: jest.fn(), createMany: jest.fn() },
        widgetAction: { deleteMany: jest.fn(), createMany: jest.fn() },
        screenDocumentRow: documentRow,
        screen: {
          findUniqueOrThrow: jest.fn().mockResolvedValue({
            projectId: 'project-1',
            isStartup: true,
          }),
          count: jest.fn().mockResolvedValue(2),
          findFirstOrThrow: jest.fn().mockResolvedValue({ id: replacementId }),
          update,
          delete: deleteScreen,
        },
      }),
    );
    const service = new ScreensService({
      $transaction: transaction,
    } as unknown as PrismaService);

    await service.remove(screenId);

    expect(update).toHaveBeenCalledWith({
      where: { id: replacementId },
      data: { isStartup: true },
    });
    expect(deleteScreen).toHaveBeenCalledWith({ where: { id: screenId } });
  });

  it('saves the complete design atomically and preserves widget hierarchy', async () => {
    const update = jest.fn().mockResolvedValue({ id: screenId });
    const deleteMany = jest.fn().mockResolvedValue({ count: 2 });
    const createMany = jest.fn().mockResolvedValue({ count: 2 });
    const widgetUpdate = jest.fn().mockResolvedValue({});
    const findUniqueOrThrow = jest.fn().mockResolvedValue({
      id: screenId,
      projectId: 'project-1',
      type: 'PAGE',
      isStartup: false,
      project: { screenWidth: 1920, screenHeight: 1080 },
      widgets: [],
    });
    const transaction = jest.fn().mockImplementation((callback) =>
      callback({
        widgetBinding: { deleteMany: jest.fn(), createMany: jest.fn() },
        widgetAction: { deleteMany: jest.fn(), createMany: jest.fn() },
        screenDocumentRow: documentRow,
        screen: {
          findUnique: jest.fn().mockResolvedValue({
            projectId: 'project-1',
            designVersion: 1,
            project: {
              languages: [{ locale: 'vi', isDefault: true }],
            },
          }),
          findUniqueOrThrow,
          update,
        },
        widgetDefinition: {
          findMany: jest.fn().mockResolvedValue([
            {
              type: 'TEXT',
              defaultWidth: 160,
              defaultHeight: 40,
              defaultConfig: { color: '#fff' },
            },
            {
              type: 'PANEL',
              defaultWidth: 400,
              defaultHeight: 300,
              defaultConfig: {},
            },
          ]),
        },
        widget: {
          findMany: jest.fn().mockResolvedValue([]),
          deleteMany,
          createMany,
          update: widgetUpdate,
        },
        widgetTranslation: {
          createMany: jest.fn(),
          updateMany: jest.fn(),
          upsert: jest.fn(),
        },
      }),
    );
    const service = new ScreensService({
      $transaction: transaction,
    } as unknown as PrismaService);

    await service.saveDesign(screenId, {
      expectedVersion: 999,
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
          name: 'Parent panel',
          type: 'PANEL',
          position: { x: 0, y: 0 },
        },
      ],
    });

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith({
      where: { id: screenId },
      data: { designVersion: { increment: 1 } },
    });
    expect(update).toHaveBeenCalledWith({
      where: { id: screenId },
      data: expect.objectContaining({ name: 'Main screen' }),
    });
    expect(deleteMany).not.toHaveBeenCalled();
    expect(createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({
          id: childId,
          parentWidgetId: null,
          width: 160,
          height: 40,
          // Catalog defaults are not merged into a saved design.
          config: {},
        }),
      ]),
    });
    expect(widgetUpdate).toHaveBeenCalledWith({
      where: { id: childId },
      data: { parentWidgetId: parentId },
    });
  });

  it('saves the submitted config as is: removed default keys stay removed, RADIO is accepted', async () => {
    const widgetUpdate = jest.fn().mockResolvedValue({});
    const createMany = jest.fn().mockResolvedValue({ count: 2 });
    const radioId = '50000000-0000-4000-8000-000000000005';
    const transaction = jest.fn().mockImplementation((callback) =>
      callback({
        widgetBinding: { deleteMany: jest.fn(), createMany: jest.fn() },
        widgetAction: { deleteMany: jest.fn(), createMany: jest.fn() },
        screenDocumentRow: documentRow,
        screen: {
          findUnique: jest.fn().mockResolvedValue({
            projectId: 'project-1',
            designVersion: 1,
            project: { languages: [{ locale: 'vi', isDefault: true }] },
          }),
          findUniqueOrThrow: jest.fn().mockResolvedValue({
            id: screenId,
            projectId: 'project-1',
            type: 'PAGE',
            isStartup: false,
            project: { screenWidth: 1920, screenHeight: 1080 },
            widgets: [],
          }),
          update: jest.fn().mockResolvedValue({ id: screenId }),
        },
        widgetDefinition: {
          findMany: jest.fn().mockResolvedValue([
            {
              type: 'TEXT',
              defaultWidth: 180,
              defaultHeight: 40,
              defaultConfig: { text: 'Text', fontSize: 16, color: '#f8fafc' },
            },
            {
              type: 'RADIO',
              defaultWidth: 160,
              defaultHeight: 40,
              defaultConfig: { label: 'Option', value: false },
            },
          ]),
        },
        widget: {
          // The saved widget still carries the leaked default color.
          findMany: jest.fn().mockResolvedValue([
            {
              id: parentId,
              type: 'TEXT',
              config: { text: 'Old', color: '#f8fafc' },
              translations: [],
            },
          ]),
          deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
          createMany,
          update: widgetUpdate,
        },
        widgetTranslation: {
          createMany: jest.fn(),
          updateMany: jest.fn(),
          upsert: jest.fn(),
        },
      }),
    );
    const service = new ScreensService({
      $transaction: transaction,
    } as unknown as PrismaService);

    await service.saveDesign(screenId, {
      expectedVersion: 1,
      widgets: [
        {
          id: parentId,
          name: 'Title',
          type: 'TEXT',
          position: { x: 0, y: 0 },
          config: { text: 'New' },
        },
        {
          id: radioId,
          name: 'Mode',
          type: 'RADIO',
          position: { x: 0, y: 50 },
          config: { label: 'Auto', value: true },
        },
      ],
    });

    const rows = (
      createMany.mock.calls[0][0] as {
        data: Array<{ id: string; type: string; config: unknown }>;
      }
    ).data.concat(
      widgetUpdate.mock.calls
        .filter(([input]) => input.data.config !== undefined)
        .map(([input]) => ({ id: input.where.id, ...input.data })),
    );
    expect(rows.find((row) => row.id === parentId)?.config).toEqual({
      text: 'New',
    });
    expect(rows.find((row) => row.id === radioId)).toEqual(
      expect.objectContaining({
        type: 'RADIO',
        width: 160,
        height: 40,
        config: { label: 'Auto', value: true },
      }),
    );
  });

  it('keeps catalog colors out of SCADA icons, including after a color reset', async () => {
    const widgetUpdate = jest.fn().mockResolvedValue({});
    const createMany = jest.fn().mockResolvedValue({ count: 2 });
    const newIconId = '50000000-0000-4000-8000-000000000006';
    const resetIconId = '50000000-0000-4000-8000-000000000007';
    const transaction = jest.fn().mockImplementation((callback) =>
      callback({
        widgetBinding: { deleteMany: jest.fn(), createMany: jest.fn() },
        widgetAction: { deleteMany: jest.fn(), createMany: jest.fn() },
        screenDocumentRow: documentRow,
        screen: {
          findUnique: jest.fn().mockResolvedValue({
            projectId: 'project-1',
            designVersion: 1,
            project: { languages: [{ locale: 'vi', isDefault: true }] },
          }),
          findUniqueOrThrow: jest.fn().mockResolvedValue({
            id: screenId,
            projectId: 'project-1',
            type: 'PAGE',
            isStartup: false,
            project: { screenWidth: 1920, screenHeight: 1080 },
            widgets: [],
          }),
          update: jest.fn().mockResolvedValue({ id: screenId }),
        },
        widgetDefinition: {
          findMany: jest.fn().mockResolvedValue([
            {
              type: 'ICON',
              defaultWidth: 48,
              defaultHeight: 48,
              // Catalog row from before 026/033.
              defaultConfig: { icon: 'circle', color: '#f8fafc' },
            },
          ]),
        },
        widget: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: resetIconId,
              type: 'ICON',
              config: { iconSet: 'scada', icon: 'motor', color: '#ff0000' },
              translations: [],
            },
          ]),
          deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
          createMany,
          update: widgetUpdate,
        },
        widgetTranslation: {
          createMany: jest.fn(),
          updateMany: jest.fn(),
          upsert: jest.fn(),
        },
      }),
    );
    const service = new ScreensService({
      $transaction: transaction,
    } as unknown as PrismaService);
    await service.saveDesign(screenId, {
      expectedVersion: 1,
      widgets: [
        {
          id: newIconId,
          name: 'Pump',
          type: 'ICON',
          position: { x: 0, y: 0 },
          config: { iconSet: 'scada', icon: 'centrifugal-pump' },
        },
        {
          id: resetIconId,
          name: 'Motor',
          type: 'ICON',
          position: { x: 60, y: 0 },
          // The inspector reset sends color: undefined, which JSON drops.
          config: { iconSet: 'scada', icon: 'motor', color: undefined },
        },
      ],
    });
    const rows = (
      createMany.mock.calls[0][0] as {
        data: Array<{ id: string; config: Record<string, unknown> }>;
      }
    ).data.concat(
      widgetUpdate.mock.calls
        .filter(([input]) => input.data.config !== undefined)
        .map(([input]) => ({ id: input.where.id, ...input.data })),
    );
    const newIcon = rows.find((row) => row.id === newIconId)?.config;
    const resetIcon = rows.find((row) => row.id === resetIconId)?.config;
    expect(newIcon).toEqual({ iconSet: 'scada', icon: 'centrifugal-pump' });
    expect(newIcon).not.toHaveProperty('color');
    expect(resetIcon?.color).toBeUndefined();
    expect(resetIcon).toEqual(
      expect.objectContaining({ iconSet: 'scada', icon: 'motor' }),
    );
  });
  it('rejects a widget type without an active catalog row', async () => {
    const transaction = jest.fn().mockImplementation((callback) =>
      callback({
        widgetBinding: { deleteMany: jest.fn(), createMany: jest.fn() },
        widgetAction: { deleteMany: jest.fn(), createMany: jest.fn() },
        screenDocumentRow: documentRow,
        screen: {
          findUnique: jest.fn().mockResolvedValue({
            projectId: 'project-1',
            designVersion: 1,
            project: { languages: [{ locale: 'vi', isDefault: true }] },
          }),
          update: jest.fn().mockResolvedValue({ id: screenId }),
        },
        widgetDefinition: { findMany: jest.fn().mockResolvedValue([]) },
        widget: { findMany: jest.fn().mockResolvedValue([]) },
      }),
    );
    const service = new ScreensService({
      $transaction: transaction,
    } as unknown as PrismaService);

    await expect(
      service.saveDesign(screenId, {
        expectedVersion: 1,
        widgets: [
          {
            id: childId,
            name: 'Mode',
            type: 'RADIO',
            position: { x: 0, y: 0 },
          },
        ],
      }),
    ).rejects.toThrow('Active widget definition not found: RADIO');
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

  it('recreates widget bindings and validates the tag project', async () => {
    const tagId = '60000000-0000-4000-8000-000000000001';
    const bindingId = '70000000-0000-4000-8000-000000000001';
    const actionId = '80000000-0000-4000-8000-000000000001';
    const createMany = jest.fn().mockResolvedValue({ count: 1 });
    const actionCreateMany = jest.fn().mockResolvedValue({ count: 1 });
    const transaction = jest.fn().mockImplementation((callback) =>
      callback({
        screenDocumentRow: documentRow,
        screen: {
          findUnique: jest.fn().mockResolvedValue({
            projectId: 'project-1',
            designVersion: 1,
            project: {
              languages: [{ locale: 'vi', isDefault: true }],
            },
          }),
          update: jest.fn().mockResolvedValue({ id: screenId }),
          findUniqueOrThrow: jest.fn().mockResolvedValue({
            id: screenId,
            width: 1920,
            height: 1080,
            background: null,
            widgets: [],
          }),
        },
        widgetDefinition: {
          findMany: jest.fn().mockResolvedValue([
            {
              type: 'TEXT',
              defaultWidth: 160,
              defaultHeight: 40,
              defaultConfig: {},
            },
          ]),
        },
        tag: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: tagId,
              projectId: 'project-1',
            },
          ]),
        },
        widget: {
          findMany: jest.fn().mockResolvedValue([]),
          deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
          createMany: jest.fn().mockResolvedValue({ count: 1 }),
          update: jest.fn().mockResolvedValue({}),
        },
        widgetBinding: { deleteMany: jest.fn(), createMany },
        widgetAction: { deleteMany: jest.fn(), createMany: actionCreateMany },
      }),
    );
    const service = new ScreensService({
      $transaction: transaction,
    } as unknown as PrismaService);

    await service.saveDesign(screenId, {
      widgets: [
        {
          id: parentId,
          name: 'Temperature',
          type: 'TEXT',
          bindings: [
            {
              id: bindingId,
              tagId,
              property: 'value',
              bindingType: 'READ',
              transform: { decimals: 1 },
            },
          ],
          actions: [
            {
              id: actionId,
              event: 'click',
              type: 'navigate',
              target: 'screen-2',
              config: { transition: 'fade' },
            },
          ],
        },
      ],
    });

    expect(createMany).toHaveBeenCalledWith({
      data: [
        {
          id: bindingId,
          widgetId: parentId,
          tagId,
          property: 'value',
          bindingType: 'READ',
          config: { decimals: 1 },
        },
      ],
    });
    expect(actionCreateMany).toHaveBeenCalledWith({
      data: [
        {
          id: actionId,
          widgetId: parentId,
          // Event and action names are stored in their canonical form.
          event: 'CLICK',
          action: 'NAVIGATE_SCREEN',
          target: 'screen-2',
          config: { transition: 'fade' },
          sortOrder: 0,
        },
      ],
    });
  });

  it('rejects duplicate binding properties before saving the design', async () => {
    const transaction = jest.fn();
    const service = new ScreensService({
      $transaction: transaction,
    } as unknown as PrismaService);

    await expect(
      service.saveDesign(screenId, {
        widgets: [
          {
            id: parentId,
            name: 'Temperature',
            type: 'TEXT',
            bindings: [
              { tagId: childId, property: 'value' },
              { tagId: childId, property: 'value' },
            ],
          },
        ],
      }),
    ).rejects.toThrow('Duplicate binding property on widget: value');
    expect(transaction).not.toHaveBeenCalled();
  });

  it('rejects a binding tag from another project before deleting widgets', async () => {
    const tagId = '60000000-0000-4000-8000-000000000002';
    const deleteMany = jest.fn();
    const transaction = jest.fn().mockImplementation((callback) =>
      callback({
        widgetBinding: { deleteMany: jest.fn(), createMany: jest.fn() },
        widgetAction: { deleteMany: jest.fn(), createMany: jest.fn() },
        screenDocumentRow: documentRow,
        screen: {
          findUnique: jest.fn().mockResolvedValue({
            projectId: 'project-1',
            designVersion: 1,
            project: {
              languages: [{ locale: 'vi', isDefault: true }],
            },
          }),
          update: jest.fn().mockResolvedValue({ id: screenId }),
        },
        widget: { findMany: jest.fn().mockResolvedValue([]) },
        widgetDefinition: {
          findMany: jest.fn().mockResolvedValue([
            {
              type: 'TEXT',
              defaultWidth: 100,
              defaultHeight: 40,
              defaultConfig: {},
            },
          ]),
        },
        tag: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: tagId,
              projectId: 'project-2',
            },
          ]),
        },
      }),
    );
    const service = new ScreensService({
      $transaction: transaction,
    } as unknown as PrismaService);

    await expect(
      service.saveDesign(screenId, {
        widgets: [
          {
            id: parentId,
            name: 'Temperature',
            type: 'TEXT',
            bindings: [{ tagId, property: 'value' }],
          },
        ],
      }),
    ).rejects.toThrow('Widget binding tag must belong to the same project');
    expect(deleteMany).not.toHaveBeenCalled();
  });

  describe('design version', () => {
    const versionedTransaction = (
      claimedCount: number,
      events?: ScreenDesignEvents,
    ) => {
      const deleteMany = jest.fn().mockResolvedValue({ count: 0 });
      const updateMany = jest.fn().mockResolvedValue({ count: claimedCount });
      const findUnique = jest
        .fn()
        .mockResolvedValueOnce({
          projectId: 'project-1',
          width: 1920,
          height: 1080,
          project: { languages: [{ locale: 'vi', isDefault: true }] },
        })
        .mockResolvedValue({ designVersion: 7 });
      const tx = {
        screenDocumentRow: documentRow,
        screen: {
          findUnique,
          updateMany,
          update: jest.fn(),
          findUniqueOrThrow: jest
            .fn()
            .mockResolvedValue({ id: screenId, designVersion: 8, widgets: [] }),
        },
        widgetDefinition: { findMany: jest.fn().mockResolvedValue([]) },
        widget: {
          findMany: jest.fn().mockResolvedValue([]),
          deleteMany,
          createMany: jest.fn(),
        },
      };
      const service = new ScreensService(
        {
          $transaction: jest
            .fn()
            .mockImplementation((callback) => callback(tx)),
        } as unknown as PrismaService,
        events,
      );
      return { service, deleteMany, updateMany };
    };

    it('rejects an editor save based on an older version without deleting widgets', async () => {
      const { service, deleteMany, updateMany } = versionedTransaction(0);

      const error: unknown = await service
        .saveDesign(
          screenId,
          { widgets: [] },
          { expectedVersion: 5, rejectStale: true },
        )
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(ConflictException);
      expect((error as ConflictException).getResponse()).toMatchObject({
        code: DESIGN_VERSION_CONFLICT,
        currentVersion: 7,
      });
      expect(updateMany).toHaveBeenCalledWith({
        where: { id: screenId, designVersion: 5 },
        data: { designVersion: { increment: 1 } },
      });
      expect(deleteMany).not.toHaveBeenCalled();
    });

    it('returns null for a stale internal claim so AI apply can rebase', async () => {
      const { service, deleteMany } = versionedTransaction(0);

      await expect(
        service.saveDesign(screenId, { widgets: [] }, { expectedVersion: 5 }),
      ).resolves.toBeNull();
      expect(deleteMany).not.toHaveBeenCalled();
    });

    it('saves when the expected version is current', async () => {
      const { service, deleteMany } = versionedTransaction(1);

      await service.saveDesign(
        screenId,
        { widgets: [] },
        { expectedVersion: 7, rejectStale: true },
      );
      expect(deleteMany).not.toHaveBeenCalled();
    });

    it('tells open editors about the stored version and the saving peer', async () => {
      const events = new ScreenDesignEvents();
      const listener = jest.fn();
      events.onSaved(listener);
      const { service } = versionedTransaction(1, events);

      await service.saveDesign(
        screenId,
        { widgets: [], clientId: 'peer-1' },
        { expectedVersion: 7, rejectStale: true },
      );
      expect(listener).toHaveBeenCalledWith({
        screenId,
        designVersion: 8,
        locale: 'vi',
        clientId: 'peer-1',
      });
    });

    it('does not announce a rejected save', async () => {
      const events = new ScreenDesignEvents();
      const listener = jest.fn();
      events.onSaved(listener);
      const { service } = versionedTransaction(0, events);

      await expect(
        service.saveDesign(screenId, { widgets: [] }, { expectedVersion: 5 }),
      ).resolves.toBeNull();
      expect(listener).not.toHaveBeenCalled();
    });
  });

  describe('text templates', () => {
    const tagId = '60000000-0000-4000-8000-000000000003';
    const template = (variables: unknown) => ({
      textTemplate: { version: 1, source: 'T: {{temp}}', variables },
    });
    const run = (
      config: Record<string, unknown>,
      tags: Array<{ id: string; projectId: string }>,
    ) => {
      const deleteMany = jest.fn();
      const transaction = jest.fn().mockImplementation((callback) =>
        callback({
          screenDocumentRow: documentRow,
          screen: {
            findUnique: jest.fn().mockResolvedValue({
              projectId: 'project-1',
              project: { languages: [{ locale: 'vi', isDefault: true }] },
            }),
            update: jest.fn().mockResolvedValue({ id: screenId }),
          },
          widget: { findMany: jest.fn().mockResolvedValue([]), deleteMany },
          widgetDefinition: {
            findMany: jest.fn().mockResolvedValue([
              {
                type: 'TEXT',
                defaultWidth: 100,
                defaultHeight: 40,
                defaultConfig: {},
              },
            ]),
          },
          tag: { findMany: jest.fn().mockResolvedValue(tags) },
        }),
      );
      const service = new ScreensService({
        $transaction: transaction,
      } as unknown as PrismaService);
      const promise = service.saveDesign(screenId, {
        widgets: [{ id: parentId, name: 'Temperature', type: 'TEXT', config }],
      });
      return { promise, transaction, deleteMany };
    };

    it('rejects a malformed template before opening a transaction', async () => {
      const { promise, transaction } = run(
        template([{ alias: '1bad', tagId: 'not-a-uuid' }]),
        [],
      );
      await expect(promise).rejects.toThrow(
        /Invalid text template on widget Temperature: .*alias is invalid; .*tagId must be a UUID/,
      );
      expect(transaction).not.toHaveBeenCalled();
    });

    it('rejects template tags of another project but tolerates deleted tags', async () => {
      const foreign = run(template([{ alias: 'temp', tagId }]), [
        { id: tagId, projectId: 'project-2' },
      ]);
      await expect(foreign.promise).rejects.toThrow(
        'Text template tag must belong to the same project',
      );
      expect(foreign.deleteMany).not.toHaveBeenCalled();
      // A deleted tag leaves a stale link that must not block autosave.
      const missing = run(template([{ alias: 'temp', tagId }]), []);
      await expect(missing.promise).rejects.not.toThrow(/Text template/);
    });
  });
});

describe('ScreensService localization', () => {
  it('preserves translations in place and marks generated values stale when source changes', async () => {
    const translationId = '90000000-0000-4000-8000-000000000001';
    const restore = jest.fn().mockResolvedValue({ count: 1 });
    const markStale = jest.fn().mockResolvedValue({ count: 1 });
    const prune = jest.fn().mockResolvedValue({ count: 1 });
    const upsert = jest.fn().mockResolvedValue({});
    const transaction = jest.fn().mockImplementation((callback) =>
      callback({
        widgetBinding: { deleteMany: jest.fn(), createMany: jest.fn() },
        widgetAction: { deleteMany: jest.fn(), createMany: jest.fn() },
        screenDocumentRow: documentRow,
        screen: {
          findUnique: jest.fn().mockResolvedValue({
            projectId: 'project-1',
            designVersion: 1,
            project: {
              languages: [
                { locale: 'vi', isDefault: true },
                { locale: 'en', isDefault: false },
              ],
            },
          }),
          update: jest.fn().mockResolvedValue({ id: screenId }),
          findUniqueOrThrow: jest.fn().mockResolvedValue({
            id: screenId,
            width: 1920,
            height: 1080,
            background: null,
            widgets: [],
          }),
        },
        widgetDefinition: {
          findMany: jest.fn().mockResolvedValue([
            {
              type: 'TEXT',
              defaultWidth: 160,
              defaultHeight: 40,
              defaultConfig: {},
            },
          ]),
        },
        widget: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: parentId,
              config: { text: 'Cũ {{value}}' },
              translations: [
                {
                  id: translationId,
                  projectId: 'project-1',
                  widgetId: parentId,
                  property: 'text',
                  locale: 'en',
                  value: 'Old {{value}}',
                  status: 'AI',
                  sourceValue: 'Cũ {{value}}',
                  createdAt: new Date('2026-01-01'),
                  updatedAt: new Date('2026-01-01'),
                },
              ],
            },
          ]),
          deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
          createMany: jest.fn().mockResolvedValue({ count: 1 }),
          update: jest.fn(),
        },
        widgetTranslation: {
          createMany: restore,
          deleteMany: prune,
          updateMany: markStale,
          upsert,
        },
      }),
    );
    const service = new ScreensService({
      $transaction: transaction,
    } as unknown as PrismaService);

    await service.saveDesign(screenId, {
      editingLocale: 'vi',
      widgets: [
        {
          id: parentId,
          name: 'Text',
          type: 'TEXT',
          config: { text: 'Mới {{value}}' },
        },
      ],
    });

    expect(restore).not.toHaveBeenCalled();
    expect(markStale).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'STALE' } }),
    );
    expect(prune).toHaveBeenCalledWith({
      where: { widgetId: parentId, property: { notIn: ['text'] } },
    });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          locale: 'vi',
          value: 'Mới {{value}}',
          sourceValue: 'Mới {{value}}',
          status: 'SOURCE',
        }),
      }),
    );
  });
});
