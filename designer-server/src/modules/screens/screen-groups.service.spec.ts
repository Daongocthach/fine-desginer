import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ScreenGroupsService } from './screen-groups.service';

const projectId = '10000000-0000-4000-8000-000000000001';
const groupId = '20000000-0000-4000-8000-000000000001';
const foreignGroupId = '20000000-0000-4000-8000-000000000002';
const screenId = '30000000-0000-4000-8000-000000000001';

function setup(overrides: Record<string, unknown> = {}) {
  const prisma = {
    screenGroup: {
      findMany: jest.fn().mockResolvedValue([{ id: groupId, parentId: null }]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      update: jest.fn().mockResolvedValue({}),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ id: groupId }),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(({ data }) => data),
    },
    screen: {
      count: jest.fn().mockResolvedValue(1),
      update: jest.fn().mockResolvedValue({}),
    },
    $transaction: jest.fn().mockResolvedValue([]),
    ...overrides,
  };
  return {
    prisma,
    service: new ScreenGroupsService(prisma as unknown as PrismaService),
  };
}

describe('ScreenGroupsService', () => {
  it('creates a group after the last sibling and trims its name', async () => {
    const { service, prisma } = setup();
    prisma.screenGroup.findFirst.mockResolvedValue({ sortOrder: 3 });
    const created = await service.create(projectId, { name: '  Lò  ' });
    expect(created).toEqual({ projectId, parentId: null, name: 'Lò', sortOrder: 4 });
  });

  it('creates a nested group only inside a group of the same project', async () => {
    const { service, prisma } = setup();
    prisma.screenGroup.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.create(projectId, { name: 'Con', parentId: foreignGroupId }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws not found when renaming a group of another project', async () => {
    const { service, prisma } = setup();
    prisma.screenGroup.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.update(projectId, foreignGroupId, { name: 'x' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('deletes a group scoped to its project and lifts its children to its parent', async () => {
    const { service, prisma } = setup();
    prisma.screenGroup.findFirst.mockResolvedValue({ id: groupId, parentId: foreignGroupId });
    await service.remove(projectId, groupId);
    expect(prisma.screenGroup.updateMany).toHaveBeenCalledWith({
      where: { projectId, parentId: groupId },
      data: { parentId: foreignGroupId },
    });
    expect(prisma.screenGroup.deleteMany).toHaveBeenCalledWith({
      where: { id: groupId, projectId },
    });
  });

  it('rejects a layout that nests a group inside its own descendant', async () => {
    const { service, prisma } = setup();
    prisma.screenGroup.findMany.mockResolvedValue([
      { id: groupId, parentId: null },
      { id: foreignGroupId, parentId: groupId },
    ]);
    await expect(
      service.saveLayout(projectId, {
        groups: [{ id: groupId, parentId: foreignGroupId, sortOrder: 1 }],
        screens: [],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('saves a layout in one transaction', async () => {
    const { service, prisma } = setup();
    await service.saveLayout(projectId, {
      groups: [{ id: groupId, parentId: null, sortOrder: 1 }],
      screens: [{ id: screenId, groupId, sortOrder: 1 }],
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.screen.update).toHaveBeenCalledWith({
      where: { id: screenId },
      data: { groupId, sortOrder: 1 },
    });
  });

  it('rejects a layout that uses a group of another project', async () => {
    const { service, prisma } = setup();
    await expect(
      service.saveLayout(projectId, {
        groups: [],
        screens: [{ id: screenId, groupId: foreignGroupId, sortOrder: 1 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects a layout that moves a screen of another project', async () => {
    const { service, prisma } = setup();
    prisma.screen.count.mockResolvedValue(0);
    await expect(
      service.saveLayout(projectId, {
        groups: [],
        screens: [{ id: screenId, groupId: null, sortOrder: 1 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
