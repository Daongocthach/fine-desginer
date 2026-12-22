import { PrismaService } from '../../database/prisma.service';
import { withTagUsageFilter } from './project-tag-usage-loader';

const projectId = '11111111-1111-4111-8111-111111111111';

/** t1 is bound on a screen, t2 and t3 are referenced nowhere. */
function prismaWithUsages() {
  const $transaction = jest.fn().mockResolvedValue([
    [{ id: 't1' }, { id: 't2' }, { id: 't3' }],
    [{ id: 's1', name: 'Main' }],
    [
      {
        id: 'w1',
        name: 'Lamp',
        type: 'lamp',
        screenId: 's1',
        config: {},
        bindings: [
          {
            tagId: 't1',
            property: 'value',
            bindingType: 'DIRECT',
            config: null,
          },
        ],
        actions: [],
      },
    ],
    [],
  ]);
  const prisma = {
    $transaction,
    tag: { findMany: jest.fn() },
    screen: { findMany: jest.fn() },
    widget: { findMany: jest.fn() },
    eventHandler: { findMany: jest.fn() },
  } as unknown as PrismaService;
  return { prisma, $transaction };
}

describe('withTagUsageFilter', () => {
  it('keeps the query and skips the usage scan without a filter', async () => {
    const { prisma, $transaction } = prismaWithUsages();
    const where = { projectId };
    await expect(withTagUsageFilter(prisma, projectId, where)).resolves.toBe(
      where,
    );
    expect($transaction).not.toHaveBeenCalled();
  });

  it('narrows to the tags nothing references', async () => {
    const { prisma } = prismaWithUsages();
    await expect(
      withTagUsageFilter(prisma, projectId, { projectId }, 'unused'),
    ).resolves.toEqual({ projectId, id: { in: ['t2', 't3'] } });
  });

  it('narrows to the referenced tags', async () => {
    const { prisma } = prismaWithUsages();
    await expect(
      withTagUsageFilter(prisma, projectId, { projectId }, 'used'),
    ).resolves.toEqual({ projectId, id: { notIn: ['t2', 't3'] } });
  });
});
