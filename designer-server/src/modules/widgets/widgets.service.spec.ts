import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { WidgetsService } from './widgets.service';

const definition = {
  type: 'NUMERIC_VALUE',
  name: 'Gauge',
  category: 'DISPLAY',
  description: null,
  icon: 'gauge',
  defaultWidth: 240,
  defaultHeight: 240,
  defaultConfig: { min: 0, max: 100, unit: '' },
  propertySchema: {},
  isActive: true,
  sortOrder: 40,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('WidgetsService', () => {
  it('creates a widget from catalog defaults and merges custom properties', async () => {
    const create = jest.fn().mockImplementation(({ data }) => data);
    const prisma = {
      widgetDefinition: { findUnique: jest.fn().mockResolvedValue(definition) },
      widget: { create },
      screen: { update: jest.fn().mockResolvedValue({}) },
      $transaction: jest.fn((operations: unknown[]) => Promise.all(operations)),
    } as unknown as PrismaService;
    const service = new WidgetsService(prisma);

    await service.create({
      screenId: '10000000-0000-4000-8000-000000000001',
      name: 'Main pressure',
      type: 'numeric_value',
      config: { max: 250, unit: 'bar' },
    });

    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'NUMERIC_VALUE',
          width: 240,
          height: 240,
          visible: true,
          locked: false,
          config: { min: 0, max: 250, unit: 'bar' },
        }),
      }),
    );
  });

  it('rejects text template tags of another project', async () => {
    const tagId = '60000000-0000-4000-8000-000000000009';
    const create = jest.fn();
    const prisma = {
      widgetDefinition: {
        findUnique: jest.fn().mockResolvedValue({
          ...definition,
          type: 'TEXT',
          defaultConfig: {},
        }),
      },
      screen: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({ projectId: 'p1' }),
      },
      tag: {
        findMany: jest.fn().mockResolvedValue([{ id: tagId, projectId: 'p2' }]),
      },
      widget: { create },
    } as unknown as PrismaService;
    const service = new WidgetsService(prisma);
    await expect(
      service.create({
        screenId: '10000000-0000-4000-8000-000000000001',
        name: 'Temperature',
        type: 'TEXT',
        config: {
          textTemplate: {
            version: 1,
            source: '{{t}}',
            variables: [{ alias: 't', tagId }],
          },
        },
      }),
    ).rejects.toThrow('Text template tag must belong to the same project');
    await expect(
      service.create({
        screenId: '10000000-0000-4000-8000-000000000001',
        name: 'Temperature',
        type: 'TEXT',
        config: { textTemplate: { version: 1, source: 1, variables: [] } },
      }),
    ).rejects.toThrow(BadRequestException);
    expect(create).not.toHaveBeenCalled();
  });
  it('rejects an inactive widget type', async () => {
    const prisma = {
      widgetDefinition: {
        findUnique: jest.fn().mockResolvedValue({
          ...definition,
          isActive: false,
        }),
      },
    } as unknown as PrismaService;
    const service = new WidgetsService(prisma);

    await expect(
      service.create({
        screenId: '10000000-0000-4000-8000-000000000001',
        name: 'Disabled gauge',
        type: 'NUMERIC_VALUE',
      }),
    ).rejects.toThrow(
      new NotFoundException('Active widget definition not found'),
    );
  });

  it('rejects a parent widget from another screen', async () => {
    const prisma = {
      widgetDefinition: { findUnique: jest.fn().mockResolvedValue(definition) },
      widget: {
        findUnique: jest.fn().mockResolvedValue({
          screenId: '20000000-0000-4000-8000-000000000002',
          parentWidgetId: null,
        }),
      },
    } as unknown as PrismaService;
    const service = new WidgetsService(prisma);

    await expect(
      service.create({
        screenId: '10000000-0000-4000-8000-000000000001',
        name: 'Nested gauge',
        type: 'NUMERIC_VALUE',
        parentWidgetId: '30000000-0000-4000-8000-000000000003',
      }),
    ).rejects.toThrow(
      new BadRequestException('Parent widget must belong to the same screen'),
    );
  });

  it('filters retired actions out of widget rows on read (findAll and findOne)', async () => {
    const rawWidget = {
      id: '30000000-0000-4000-8000-000000000001',
      screenId: '10000000-0000-4000-8000-000000000001',
      name: 'Auth Button',
      type: 'BUTTON',
      config: {},
      actions: [
        {
          id: '40000000-0000-4000-8000-000000000001',
          event: 'CLICK',
          action: 'LOGIN',
        },
        {
          id: '40000000-0000-4000-8000-000000000002',
          event: 'CLICK',
          action: 'NAVIGATE_SCREEN',
          target: 's1',
        },
      ],
      bindings: [],
    };
    const prisma = {
      widget: {
        findMany: jest.fn().mockResolvedValue([rawWidget]),
        findUniqueOrThrow: jest.fn().mockResolvedValue(rawWidget),
      },
    } as unknown as PrismaService;
    const service = new WidgetsService(prisma);
    const user = {
      id: 'u1',
      sessionId: 's1',
      role: 'ADMIN',
      username: 'admin',
      permissions: [],
    };

    const all = await service.findAll(
      user,
      '10000000-0000-4000-8000-000000000001',
    );
    expect(all[0].actions).toEqual([
      {
        id: '40000000-0000-4000-8000-000000000002',
        event: 'CLICK',
        action: 'NAVIGATE_SCREEN',
        target: 's1',
      },
    ]);

    const one = await service.findOne(rawWidget.id);
    expect(one.actions).toEqual([
      {
        id: '40000000-0000-4000-8000-000000000002',
        event: 'CLICK',
        action: 'NAVIGATE_SCREEN',
        target: 's1',
      },
    ]);
  });
});
