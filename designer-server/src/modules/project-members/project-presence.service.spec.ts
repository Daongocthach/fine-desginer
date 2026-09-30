import { ProjectPresenceService } from './project-presence.service';

describe('ProjectPresenceService', () => {
  const users = {
    first: { id: 'user-1', username: 'first', displayName: 'First User' },
    second: { id: 'user-2', username: 'second', displayName: 'Second User' },
  };
  const prisma = {
    user: {
      findUniqueOrThrow: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(
          where.id === users.first.id ? users.first : users.second,
        ),
      ),
    },
  };

  beforeEach(() => jest.clearAllMocks());

  it('shows the same account once per browser and removes it after the browser disconnects', async () => {
    const service = new ProjectPresenceService(prisma as never);
    const firstEvents: Array<{ data?: unknown }> = [];
    const duplicateEvents: Array<{ data?: unknown }> = [];
    const secondEvents: Array<{ data?: unknown }> = [];
    const first = (
      await service.connect('project-1', users.first.id, 'user-1:chrome')
    ).subscribe((event) => firstEvents.push(event));
    const duplicate = (
      await service.connect('project-1', users.first.id, 'user-1:chrome')
    ).subscribe((event) => duplicateEvents.push(event));
    const second = (
      await service.connect('project-1', users.first.id, 'user-1:edge')
    ).subscribe((event) => secondEvents.push(event));

    expect(secondEvents.at(-1)?.data).toEqual({
      users: [
        { ...users.first, presenceId: 'user-1:chrome' },
        { ...users.first, presenceId: 'user-1:edge' },
      ],
    });

    first.unsubscribe();
    expect(duplicateEvents.at(-1)?.data).toEqual({
      users: [
        { ...users.first, presenceId: 'user-1:chrome' },
        { ...users.first, presenceId: 'user-1:edge' },
      ],
    });

    duplicate.unsubscribe();
    expect(secondEvents.at(-1)?.data).toEqual({
      users: [{ ...users.first, presenceId: 'user-1:edge' }],
    });
    second.unsubscribe();
  });
});
