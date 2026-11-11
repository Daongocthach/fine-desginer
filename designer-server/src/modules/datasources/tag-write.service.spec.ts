import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DataType } from 'node-opcua';
import { PrismaService } from '../../database/prisma.service';
import {
  coerceVariantValue,
  OpcUaClientService,
} from './opc-ua-client.service';
import { TagWriteService } from './tag-write.service';

describe('coerceVariantValue', () => {
  it('converts values to the node data type', () => {
    expect(coerceVariantValue(DataType.Boolean, 1)).toBe(true);
    expect(coerceVariantValue(DataType.Boolean, 'false')).toBe(false);
    expect(coerceVariantValue(DataType.Int16, '12')).toBe(12);
    expect(coerceVariantValue(DataType.Double, 1.5)).toBe(1.5);
    expect(coerceVariantValue(DataType.String, 3)).toBe('3');
  });

  it('rejects values that do not fit', () => {
    expect(() => coerceVariantValue(DataType.Int32, 1.5)).toThrow(
      BadRequestException,
    );
    expect(() => coerceVariantValue(DataType.Double, 'abc')).toThrow(
      BadRequestException,
    );
    expect(() => coerceVariantValue(DataType.Boolean, 'maybe')).toThrow(
      BadRequestException,
    );
    expect(() => coerceVariantValue(DataType.Int64, 1)).toThrow(
      BadRequestException,
    );
  });
});

describe('TagWriteService', () => {
  const tag = {
    id: 'tag',
    address: 'ns=1;s=Pump.Start',
    access: 'READ_WRITE',
    datasourceId: 'ds',
    datasource: { type: 'OPC_UA', config: { endpoint: 'opc.tcp://plc:4840' } },
    project: { status: 'RUNNING' },
  };
  const prisma = { tag: { findFirst: jest.fn() } };
  const opcUa = { parseConfig: jest.fn(), write: jest.fn() };
  const service = new TagWriteService(
    prisma as unknown as PrismaService,
    opcUa as unknown as OpcUaClientService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.tag.findFirst.mockResolvedValue(tag);
    opcUa.parseConfig.mockReturnValue({ endpoint: 'opc.tcp://plc:4840' });
    opcUa.write.mockResolvedValue('Good');
  });

  it('writes a writable tag of a running project from the runtime', async () => {
    await expect(
      service.write('project', { tagId: 'tag', value: true }, 'user'),
    ).resolves.toMatchObject({ tagId: 'tag', status: 'Good' });
    expect(prisma.tag.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'tag', projectId: 'project' } }),
    );
    expect(opcUa.write).toHaveBeenCalledWith(
      { endpoint: 'opc.tcp://plc:4840' },
      'ns=1;s=Pump.Start',
      true,
    );
  });

  it('refuses unknown, read-only and non-scalar writes', async () => {
    await expect(
      service.write('project', { tagId: 'tag', value: { x: 1 } }),
    ).rejects.toBeInstanceOf(BadRequestException);

    prisma.tag.findFirst.mockResolvedValue(null);
    await expect(
      service.write('project', { tagId: 'tag', value: 1 }),
    ).rejects.toBeInstanceOf(NotFoundException);

    prisma.tag.findFirst.mockResolvedValue({ ...tag, access: 'READ' });
    await expect(
      service.write('project', { tagId: 'tag', value: 1 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(opcUa.write).not.toHaveBeenCalled();
  });

  it('applies the designer/runtime connection rule', async () => {
    await expect(
      service.write('project', {
        tagId: 'tag',
        value: 1,
        consumer: 'designer',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    prisma.tag.findFirst.mockResolvedValue({
      ...tag,
      project: { status: 'STOPPED' },
    });
    await expect(
      service.write('project', { tagId: 'tag', value: 1 }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('reports a rejected write', async () => {
    opcUa.write.mockResolvedValue('BadNotWritable');
    await expect(
      service.write('project', { tagId: 'tag', value: 1 }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('TagWriteService internal variables', () => {
  const variable = {
    id: 'var',
    address: 'weather',
    access: 'READ_WRITE',
    dataType: 'JSON',
    datasourceId: 'internal',
    datasource: { type: 'INTERNAL', config: {} },
    project: { status: 'STOPPED' },
  };
  const prisma = { tag: { findFirst: jest.fn(), findMany: jest.fn() } };
  const opcUa = { parseConfig: jest.fn(), write: jest.fn() };
  const releases = { writableTagIds: jest.fn() };
  const store = { write: jest.fn() };
  const variables = { write: jest.fn() };
  const service = new TagWriteService(
    prisma as unknown as PrismaService,
    opcUa as unknown as OpcUaClientService,
    releases as never,
    store as never,
    variables as never,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.tag.findFirst.mockResolvedValue(variable);
    prisma.tag.findMany.mockResolvedValue([{ id: 'var' }]);
  });

  it('stores a JSON value and pushes it to watchers', async () => {
    const value = { temp: 31.5, city: 'HCM' };
    const result = await service.write('project', {
      tagId: 'var',
      value,
      consumer: 'designer',
    });
    expect(result).toMatchObject({ tagId: 'var', status: 'Good' });
    expect(variables.write).toHaveBeenCalledWith(
      'internal',
      'iv|var',
      expect.objectContaining({ value, quality: 'Good' }),
    );
    const pushed = store.write.mock.calls[0][1] as Map<string, unknown>;
    expect(pushed.get('iv|var')).toMatchObject({ value });
    expect(opcUa.write).not.toHaveBeenCalled();
  });

  it('accepts null (reset)', async () => {
    await service.write('project', {
      tagId: 'var',
      value: null,
      consumer: 'designer',
    });
    expect(variables.write.mock.calls[0][2]).toMatchObject({ value: null });
  });

  it('rejects values of another type', async () => {
    prisma.tag.findFirst.mockResolvedValue({ ...variable, dataType: 'NUMBER' });
    await expect(
      service.write('project', {
        tagId: 'var',
        value: 'abc',
        consumer: 'designer',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(variables.write).not.toHaveBeenCalled();
  });

  it('lets runtime scripts write variables no widget writes', async () => {
    prisma.tag.findFirst.mockResolvedValue({
      ...variable,
      project: { status: 'RUNNING' },
    });
    await service.writeVariable('project', {
      name: 'Weather',
      value: [1, 2],
      consumer: 'runtime',
    });
    expect(prisma.tag.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ externalId: 'weather' }),
      }),
    );
    expect(releases.writableTagIds).not.toHaveBeenCalled();
    expect(variables.write).toHaveBeenCalled();
  });

  it('keeps the designer/runtime rule', async () => {
    await expect(
      service.write('project', { tagId: 'var', value: 1, consumer: 'runtime' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('lets REST API functions save variables whether or not the project runs', async () => {
    prisma.tag.findFirst.mockResolvedValue({
      ...variable,
      project: { status: 'RUNNING' },
    });
    await expect(
      service.write('project', {
        tagId: 'var',
        value: 1,
        consumer: 'designer',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    await service.writeVariable(
      'project',
      { name: 'Weather', value: 1, consumer: 'designer' },
      undefined,
      { source: 'http-api' },
    );
    prisma.tag.findFirst.mockResolvedValue(variable);
    await service.writeVariable(
      'project',
      { name: 'Weather', value: 2, consumer: 'runtime' },
      undefined,
      { source: 'http-api' },
    );
    expect(variables.write).toHaveBeenCalledTimes(2);
  });

  it('reports unknown variable names', async () => {
    prisma.tag.findMany.mockResolvedValue([]);
    await expect(
      service.writeVariable('project', { name: 'nope', value: 1 }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('refuses read-only variables', async () => {
    prisma.tag.findFirst.mockResolvedValue({ ...variable, access: 'READ' });
    await expect(
      service.write('project', {
        tagId: 'var',
        value: 1,
        consumer: 'designer',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('TagWriteService session variables', () => {
  const sessionVariable = {
    id: 'var',
    address: 'view_mode',
    access: 'READ_WRITE',
    dataType: 'NUMBER',
    config: { scope: 'SESSION' },
    datasourceId: 'internal',
    datasource: { type: 'INTERNAL', config: {} },
    project: { status: 'RUNNING' },
  };
  const prisma = { tag: { findFirst: jest.fn(), findMany: jest.fn() } };
  const variables = { write: jest.fn() };
  const store = { write: jest.fn() };
  const service = new TagWriteService(
    prisma as unknown as PrismaService,
    {} as OpcUaClientService,
    undefined,
    store as never,
    variables as never,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.tag.findFirst.mockResolvedValue(sessionVariable);
    prisma.tag.findMany.mockResolvedValue([
      { id: 'var', config: { scope: 'SESSION' } },
    ]);
  });

  it('refuses a write by tag id, client-only (400)', async () => {
    await expect(
      service.write('project', { tagId: 'var', value: 2, consumer: 'runtime' }),
    ).rejects.toThrow(
      new BadRequestException('session variable is client-only'),
    );
    expect(variables.write).not.toHaveBeenCalled();
    expect(store.write).not.toHaveBeenCalled();
  });

  it('refuses a script write by name and reports it per tag in multi-writes', async () => {
    await expect(
      service.writeVariable(
        'project',
        { name: 'view_mode', value: 2 },
        undefined,
        {
          source: 'startup-script',
        },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    const results = await service.writeMany('project', [
      { tagId: 'var', value: 2, consumer: 'runtime' },
    ]);
    expect(results[0]).toMatchObject({
      tagId: 'var',
      error: 'session variable is client-only',
    });
    expect(variables.write).not.toHaveBeenCalled();
  });

  it('refuses to serve a session variable value from the server', async () => {
    await expect(
      service.assertServerTag('project', 'var'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('still writes PROJECT variables', async () => {
    prisma.tag.findFirst.mockResolvedValue({
      ...sessionVariable,
      config: { scope: 'PROJECT' },
    });
    await service.write('project', {
      tagId: 'var',
      value: 2,
      consumer: 'runtime',
    });
    expect(variables.write).toHaveBeenCalled();
  });
});
