import { WidgetCategory } from './widget-category.enum';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { RETIRED_WIDGET_TYPES } from '../../hmi-core/retired-equipment';
import { REMOVED_WIDGET_TYPES } from '../../hmi-core/runtime-retired';
import { Role } from '../../common/enums/role.enum';
import { PrismaService } from '../../database/prisma.service';
import { WidgetDefinitionsService } from './widget-definitions.service';

describe('WidgetDefinitionsService', () => {
  it.each([...RETIRED_WIDGET_TYPES, ...REMOVED_WIDGET_TYPES])(
    'does not recreate the retired %s type',
    async (type) => {
      const create = jest.fn();
      const service = new WidgetDefinitionsService({
        widgetDefinition: { create },
      } as unknown as PrismaService);
      await expect(
        service.create({
          type,
          name: 'Retired',
          category: WidgetCategory.BASIC,
        }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(create).not.toHaveBeenCalled();
      await expect(
        service.findOne(type, {
          id: 'u',
          username: 'admin',
          role: Role.ADMIN,
          sessionId: 's',
          permissions: ['widgets.manage_catalog'],
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
    },
  );

  it('hides inactive definitions from non-admin users', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = {
      widgetDefinition: { findMany },
    } as unknown as PrismaService;
    const service = new WidgetDefinitionsService(prisma);

    await service.findAll(
      {
        id: '10000000-0000-4000-8000-000000000001',
        username: 'engineer',
        role: Role.ENGINEER,
        sessionId: 'session-id',
      },
      { includeInactive: true },
    );

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          isActive: true,
          type: { notIn: [...RETIRED_WIDGET_TYPES, ...REMOVED_WIDGET_TYPES] },
        },
      }),
    );
  });

  it('lets admins request inactive definitions', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = {
      widgetDefinition: { findMany },
    } as unknown as PrismaService;
    const service = new WidgetDefinitionsService(prisma);

    await service.findAll(
      {
        id: '10000000-0000-4000-8000-000000000001',
        username: 'admin',
        role: Role.ADMIN,
        permissions: ['widgets.manage_catalog'],
        sessionId: 'session-id',
      },
      { includeInactive: true },
    );

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          isActive: undefined,
          type: { notIn: [...RETIRED_WIDGET_TYPES, ...REMOVED_WIDGET_TYPES] },
        },
      }),
    );
  });
});
