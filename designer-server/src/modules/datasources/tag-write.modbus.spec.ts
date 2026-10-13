import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ModbusClientService } from './modbus/modbus-client.service';
import { ModbusError } from './modbus/modbus-errors';
import { OpcUaClientService } from './opc-ua-client.service';
import { TagWriteService } from './tag-write.service';

describe('TagWriteService (Modbus TCP)', () => {
  const datasource = {
    type: 'MODBUS_TCP',
    config: { host: '127.0.0.1', port: 502, unitId: 1 },
  };
  const setpoint = {
    id: 'sp',
    address: 'HR:10',
    dataType: 'INT16',
    config: { modbus: { scale: 0.1 } },
    access: 'READ_WRITE',
    datasourceId: 'ds',
    datasource,
    project: { status: 'RUNNING' },
  };
  const prisma = { tag: { findFirst: jest.fn() } };
  const opcUa = { parseConfig: jest.fn(), write: jest.fn() };
  const modbus = { write: jest.fn() };
  const service = new TagWriteService(
    prisma as unknown as PrismaService,
    opcUa as unknown as OpcUaClientService,
    undefined,
    undefined,
    undefined,
    modbus as unknown as ModbusClientService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.tag.findFirst.mockResolvedValue(setpoint);
    modbus.write.mockResolvedValue({ writtenAt: Date.now(), latencyMs: 3 });
  });

  it('unscales and writes a holding register', async () => {
    await expect(
      service.write('project', { tagId: 'sp', value: 12.3 }, 'user'),
    ).resolves.toMatchObject({ tagId: 'sp', status: 'Good' });
    expect(modbus.write).toHaveBeenCalledWith(
      expect.objectContaining({ host: '127.0.0.1', port: 502, unitId: 1 }),
      { area: 'HR', offset: 10, registers: [123] },
    );
    expect(opcUa.write).not.toHaveBeenCalled();
  });

  it('writes a coil', async () => {
    prisma.tag.findFirst.mockResolvedValue({
      ...setpoint,
      address: 'CO:2',
      dataType: 'BOOL',
      config: {},
    });
    await service.write('project', { tagId: 'sp', value: 'true' });
    expect(modbus.write).toHaveBeenCalledWith(expect.anything(), {
      area: 'CO',
      offset: 2,
      bit: true,
    });
  });

  it('refuses read-only tags and values that do not fit', async () => {
    prisma.tag.findFirst.mockResolvedValue({ ...setpoint, access: 'READ' });
    await expect(
      service.write('project', { tagId: 'sp', value: 1 }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    prisma.tag.findFirst.mockResolvedValue(setpoint);
    await expect(
      service.write('project', { tagId: 'sp', value: 99999 }),
    ).rejects.toBeInstanceOf(BadRequestException);

    prisma.tag.findFirst.mockResolvedValue({
      ...setpoint,
      address: 'IR:0',
      config: {},
    });
    await expect(
      service.write('project', { tagId: 'sp', value: 1 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(modbus.write).not.toHaveBeenCalled();
  });

  it('maps PLC exceptions and communication failures', async () => {
    modbus.write.mockRejectedValue(new ModbusError('MODBUS_EXCEPTION', 2));
    await expect(
      service.write('project', { tagId: 'sp', value: 1 }),
    ).rejects.toBeInstanceOf(ConflictException);

    modbus.write.mockRejectedValue(new ModbusError('TIMEOUT'));
    await expect(
      service.write('project', { tagId: 'sp', value: 1 }),
    ).rejects.toBeInstanceOf(BadGatewayException);

    modbus.write.mockRejectedValue(new ModbusError('HOST_NOT_ALLOWED'));
    await expect(
      service.write('project', { tagId: 'sp', value: 1 }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('applies the designer/runtime connection rule', async () => {
    await expect(
      service.write('project', { tagId: 'sp', value: 1, consumer: 'designer' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(modbus.write).not.toHaveBeenCalled();
  });
});
