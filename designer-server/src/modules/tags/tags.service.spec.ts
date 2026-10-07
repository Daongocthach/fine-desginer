import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { TagMetadataCache } from '../datasources/tag-metadata-cache.service';
import { TagsService } from './tags.service';

const projectA = '10000000-0000-4000-8000-00000000000a';
const ownDatasource = '30000000-0000-4000-8000-00000000000a';
const foreignDatasource = '30000000-0000-4000-8000-00000000000b';
const tagId = '40000000-0000-4000-8000-000000000001';

describe('TagsService connection ownership', () => {
  const tagInput = {
    externalId: 'ns=1;s=A',
    name: 'A',
    address: 'ns=1;s=A',
    dataType: 'Boolean',
  };
  function setup() {
    const findFirst = jest.fn(
      ({ where }: { where: { id: string; projectId: string } }) =>
        Promise.resolve(
          where.id === ownDatasource && where.projectId === projectA
            ? { id: ownDatasource }
            : null,
        ),
    );
    const create = jest
      .fn()
      .mockResolvedValue({ id: tagId, projectId: projectA });
    const update = jest
      .fn()
      .mockResolvedValue({ id: tagId, projectId: projectA });
    const prisma = {
      datasource: { findFirst },
      tag: {
        create,
        update,
        findUniqueOrThrow: jest.fn().mockResolvedValue({ projectId: projectA }),
      },
      $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
    };
    const service = new TagsService(
      prisma as unknown as PrismaService,
      { invalidate: jest.fn() } as unknown as TagMetadataCache,
    );
    return { service, findFirst, create, update };
  }

  it('creates a tag on a connection of its project', async () => {
    const { service, create, findFirst } = setup();
    await service.create({
      ...tagInput,
      projectId: projectA,
      datasourceId: ownDatasource,
    } as never);
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: ownDatasource, projectId: projectA },
      }),
    );
    expect(create).toHaveBeenCalled();
  });

  it('refuses a connection of another project on create, bulk create and update', async () => {
    const { service, create, update } = setup();
    await expect(
      service.create({
        ...tagInput,
        projectId: projectA,
        datasourceId: foreignDatasource,
      } as never),
    ).rejects.toThrow(new BadRequestException('Datasource not found'));
    await expect(
      service.createBulk({
        projectId: projectA,
        datasourceId: foreignDatasource,
        tags: [tagInput],
      } as never),
    ).rejects.toThrow('Datasource not found');
    await expect(
      service.update(tagId, { datasourceId: foreignDatasource } as never),
    ).rejects.toThrow('Datasource not found');
    expect(create).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('maps a composite foreign key violation to 400', async () => {
    const { service, create } = setup();
    create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('fk', {
        code: 'P2003',
        clientVersion: 'x',
      }),
    );
    await expect(
      service.create({
        ...tagInput,
        projectId: projectA,
        datasourceId: ownDatasource,
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
