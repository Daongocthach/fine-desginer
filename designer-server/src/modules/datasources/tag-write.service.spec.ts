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
