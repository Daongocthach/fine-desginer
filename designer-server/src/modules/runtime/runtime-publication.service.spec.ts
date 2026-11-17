import { ConflictException } from '@nestjs/common';
import type { PrismaService } from '../../database/prisma.service';
import type { ReleasesService } from '../hmi/releases.service';
import type { DatabaseQueryService } from '../database-connections/query/database-query.service';
import { RuntimePublicationService } from './runtime-publication.service';

const snapshot = {
  project: { defaultScreenId: 'main', loginScreenId: 'login' },
  screens: [
    { id: 'main', config: { access: { allowedRoleIds: ['operator'] } } },
    { id: 'login' },
  ],
  widgetsByScreen: {
    main: [
      {
        id: 'label',
        type: 'TEXT',
        config: { access: { allowedRoleIds: ['admin'] } },
        bindings: [],
        actions: [],
      },
    ],
  },
  runtimeAccess: { roles: [{ id: 'admin' }] },
  eventHandlers: [
    { action: 'LOGIN' },
    { action: 'NOTIFY', config: { message: 'hello' } },
  ],
};
describe('public runtime publication', () => {
  const active = jest.fn();
  const service = new RuntimePublicationService(
    { active } as unknown as ReleasesService,
    {} as PrismaService,
    {} as DatabaseQueryService,
      {} as never,
  );
  beforeEach(() => {
    active.mockReset().mockResolvedValue({ id: 'release', snapshot });
  });
  it('exposes all screens/widgets regardless of legacy roles, keeping project startup', async () => {
    const publication = await service.publication('project');
    expect(publication.snapshot).toMatchObject({
      project: { defaultScreenId: 'main' },
      screens: [{ id: 'main' }, { id: 'login' }],
      widgetsByScreen: { main: [{ id: 'label' }] },
      eventHandlers: [{ action: 'NOTIFY' }],
    });
    expect(publication.snapshot).not.toHaveProperty('runtimeAccess');
    expect(publication.snapshot).not.toHaveProperty('project.loginScreenId');
    expect(snapshot).toHaveProperty('runtimeAccess');
    expect(active).toHaveBeenCalledWith('project');
  });
  it('retains release mismatch checks and rejects unpublished projects', async () => {
    await expect(service.publication('project', 'old')).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(
      service.assertActiveRelease('project', 'old'),
    ).rejects.toBeInstanceOf(ConflictException);
    active.mockRejectedValue(new Error('Project has not been published'));
    await expect(service.assertPublished('project')).rejects.toThrow(
      'not been published',
    );
  });
});
