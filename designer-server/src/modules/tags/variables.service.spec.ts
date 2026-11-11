import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { TagMetadataCache } from '../datasources/tag-metadata-cache.service';
import { VariablesService } from './variables.service';

const projectId = '10000000-0000-4000-8000-00000000000a';

describe('VariablesService', () => {
  function setup(existingDatasource: { id: string } | null = { id: 'ds' }) {
    const tx = {
      $executeRaw: jest.fn(),
      tag: { delete: jest.fn() },
      widgetBinding: { findMany: jest.fn().mockResolvedValue([]) },
      datasource: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'new-ds' }),
      },
    };
    const prisma = {
      project: { findUnique: jest.fn().mockResolvedValue({ id: projectId }) },
      datasource: {
        findFirst: jest.fn().mockResolvedValue(existingDatasource),
      },
      tag: {
        create: jest.fn(({ data }) => Promise.resolve({ id: 'v1', ...data })),
        update: jest.fn(({ data }) =>
          Promise.resolve({
            id: 'v1',
            datasourceId: 'ds',
            name: 'weather',
            dataType: 'JSON',
            ...data,
          }),
        ),
        findFirst: jest.fn().mockResolvedValue({
          id: 'v1',
          datasourceId: 'ds',
          name: 'weather',
          dataType: 'JSON',
        }),
        findMany: jest.fn().mockResolvedValue([]),
        delete: jest.fn(),
      },
      $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
    };
    const metadata = { invalidate: jest.fn() };
    const values = { remove: jest.fn() };
    const store = { write: jest.fn() };
    const service = new VariablesService(
      prisma as unknown as PrismaService,
      metadata as unknown as TagMetadataCache,
      values as never,
      store as never,
    );
    return { service, prisma, tx, metadata, values, store };
  }

  it('creates a variable with only a name and a type', async () => {
    const { service, prisma, metadata } = setup();
    await service.create(projectId, { name: 'Weather', dataType: 'JSON' });
    expect(prisma.tag.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          datasourceId: 'ds',
          name: 'Weather',
          address: 'Weather',
          externalId: 'weather',
          dataType: 'JSON',
          access: 'READ_WRITE',
        }),
      }),
    );
    expect(metadata.invalidate).toHaveBeenCalledWith(projectId);
  });

  it('creates the internal datasource with the first variable', async () => {
    const { service, prisma, tx } = setup(null);
    await service.create(projectId, { name: 'count', dataType: 'NUMBER' });
    expect(tx.datasource.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ projectId, type: 'INTERNAL' }),
      }),
    );
    expect(prisma.tag.create.mock.calls[0][0].data.datasourceId).toBe('new-ds');
  });

  it('reports a duplicate name', async () => {
    const { service, prisma } = setup();
    prisma.tag.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(
      service.create(projectId, { name: 'weather', dataType: 'JSON' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('resets the value when the type changes', async () => {
    const { service, values, store } = setup();
    await service.update(projectId, 'v1', { dataType: 'STRING' });
    expect(values.remove).toHaveBeenCalledWith('ds', ['iv|v1']);
    const pushed = store.write.mock.calls[0][1] as Map<string, unknown>;
    expect(pushed.get('iv|v1')).toMatchObject({ value: null });
  });

  it('keeps the value on rename', async () => {
    const { service, prisma, values } = setup();
    await service.update(projectId, 'v1', { name: 'forecast' });
    expect(prisma.tag.update.mock.calls[0][0].data).toMatchObject({
      name: 'forecast',
      externalId: 'forecast',
    });
    expect(values.remove).not.toHaveBeenCalled();
  });

  it('deletes the variable and its value', async () => {
    const { service, tx, values } = setup();
    await service.remove(projectId, 'v1');
    // In the transaction that also removes its bindings from screen documents.
    expect(tx.tag.delete).toHaveBeenCalledWith({ where: { id: 'v1' } });
    expect(values.remove).toHaveBeenCalledWith('ds', ['iv|v1']);
  });

  it('only manages variables of the project', async () => {
    const { service, prisma } = setup();
    prisma.tag.findFirst.mockResolvedValue(null);
    await expect(service.remove(projectId, 'other')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('stores the scope in the tag config and returns it without the config', async () => {
    const { service, prisma } = setup();
    const result = await service.create(projectId, {
      name: 'view_mode',
      dataType: 'NUMBER',
      scope: 'SESSION',
    });
    expect(prisma.tag.create.mock.calls[0][0].data.config).toEqual({
      scope: 'SESSION',
    });
    expect(result).toMatchObject({ scope: 'SESSION' });
    expect(result).not.toHaveProperty('config');
  });

  it('defaults a new variable to PROJECT scope', async () => {
    const { service, prisma } = setup();
    const result = await service.create(projectId, {
      name: 'weather',
      dataType: 'JSON',
    });
    expect(prisma.tag.create.mock.calls[0][0].data.config).toEqual({
      scope: 'PROJECT',
    });
    expect(result.scope).toBe('PROJECT');
  });

  it('resets the value when the scope changes', async () => {
    const { service, prisma, values, store } = setup();
    prisma.tag.findFirst.mockResolvedValue({
      id: 'v1',
      datasourceId: 'ds',
      name: 'weather',
      dataType: 'JSON',
      config: { scope: 'PROJECT' },
    });
    const result = await service.update(projectId, 'v1', { scope: 'SESSION' });
    expect(prisma.tag.update.mock.calls[0][0].data.config).toEqual({
      scope: 'SESSION',
    });
    expect(values.remove).toHaveBeenCalledWith('ds', ['iv|v1']);
    expect(store.write).toHaveBeenCalled();
    expect(result.scope).toBe('SESSION');
  });

  it('keeps the value when the scope is unchanged', async () => {
    const { service, prisma, values } = setup();
    prisma.tag.findFirst.mockResolvedValue({
      id: 'v1',
      datasourceId: 'ds',
      name: 'weather',
      dataType: 'JSON',
      config: { scope: 'SESSION' },
    });
    await service.update(projectId, 'v1', { scope: 'SESSION' });
    expect(values.remove).not.toHaveBeenCalled();
  });
});
