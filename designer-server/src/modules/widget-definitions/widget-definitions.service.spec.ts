import { Role } from '../../common/enums/role.enum';
import { PrismaService } from '../../database/prisma.service';
import { WidgetDefinitionsService } from './widget-definitions.service';

describe('WidgetDefinitionsService', () => {
  it('hides inactive definitions from non-admin users', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma = {
      widgetDefinition: { findMany },
    } as unknown as PrismaService;
    const service = new WidgetDefinitionsService(prisma);

    await service.findAll(
      {
        id: '10000000-0000-4000-8000-000000000001',
        email: 'engineer@example.com',
        role: Role.ENGINEER,
        sessionId: 'session-id',
      },
      { includeInactive: true },
    );

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true } }),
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
        email: 'admin@example.com',
        role: Role.ADMIN,
        permissions: ['widgets.manage_catalog'],
        sessionId: 'session-id',
      },
      { includeInactive: true },
    );

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: undefined } }),
    );
  });
});
