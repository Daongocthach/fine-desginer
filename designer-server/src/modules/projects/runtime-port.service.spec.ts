import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { RuntimePortService } from './runtime-port.service';

describe('RuntimePortService', () => {
  let service: RuntimePortService;
  let prisma: {
    project: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
    };
  };
  let config: { get: jest.Mock };

  const createService = (first: number | null = 9001, last: number | null = 9005) => {
    prisma = {
      project: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
      },
    };
    config = {
      get: jest.fn((key: string) => {
        if (key === 'RUNTIME_PORT_FIRST') return first ?? undefined;
        if (key === 'RUNTIME_PORT_LAST') return last ?? undefined;
        return undefined;
      }),
    };
    return new RuntimePortService(
      prisma as unknown as PrismaService,
      config as unknown as ConfigService,
    );
  };

  beforeEach(() => {
    service = createService(9001, 9005);
  });

  describe('allocate', () => {
    it('returns null if feature is disabled', async () => {
      const disabledService = createService(null, null);
      const result = await disabledService.allocate('p-1');
      expect(result).toBeNull();
      expect(prisma.project.findUnique).not.toHaveBeenCalled();
    });

    it('returns null if project does not exist', async () => {
      prisma.project.findUnique.mockResolvedValue(null);
      const result = await service.allocate('p-missing');
      expect(result).toBeNull();
      expect(prisma.project.update).not.toHaveBeenCalled();
    });

    it('returns existing port without calling update if project already has a port', async () => {
      prisma.project.findUnique.mockResolvedValue({ runtimePort: 9003 });
      const result = await service.allocate('p-1');
      expect(result).toBe(9003);
      expect(prisma.project.update).not.toHaveBeenCalled();
    });

    it('allocates the smallest free port in range', async () => {
      prisma.project.findUnique.mockResolvedValue({ runtimePort: null });
      prisma.project.findMany.mockResolvedValue([{ runtimePort: 9001 }, { runtimePort: 9002 }]);
      prisma.project.update.mockResolvedValue({ runtimePort: 9003 });

      const result = await service.allocate('p-1');
      expect(result).toBe(9003);
      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: 'p-1' },
        data: { runtimePort: 9003 },
        select: { runtimePort: true },
      });
    });

    it('retries on P2002 collision and allocates next available port', async () => {
      prisma.project.findUnique.mockResolvedValue({ runtimePort: null });
      prisma.project.findMany.mockResolvedValue([]);

      const p2002Error = new Prisma.PrismaClientKnownRequestError('Unique collision', {
        code: 'P2002',
        clientVersion: 'test',
      });

      // First attempt for 9001 fails with P2002, second attempt for 9002 succeeds
      prisma.project.update
        .mockRejectedValueOnce(p2002Error)
        .mockResolvedValueOnce({ runtimePort: 9002 });

      const result = await service.allocate('p-1');
      expect(result).toBe(9002);
      expect(prisma.project.update).toHaveBeenCalledTimes(2);
    });

    it('returns null and logs warning when range is exhausted', async () => {
      prisma.project.findUnique.mockResolvedValue({ runtimePort: null });
      prisma.project.findMany.mockResolvedValue([
        { runtimePort: 9001 },
        { runtimePort: 9002 },
        { runtimePort: 9003 },
        { runtimePort: 9004 },
        { runtimePort: 9005 },
      ]);

      const result = await service.allocate('p-1');
      expect(result).toBeNull();
      expect(prisma.project.update).not.toHaveBeenCalled();
    });
  });

  describe('get', () => {
    it('throws NotFoundException if project not found', async () => {
      prisma.project.findUnique.mockResolvedValue(null);
      await expect(service.get('p-missing')).rejects.toThrow(NotFoundException);
    });

    it('returns runtimePort, first, and last', async () => {
      prisma.project.findUnique.mockResolvedValue({ runtimePort: 9002 });
      const res = await service.get('p-1');
      expect(res).toEqual({
        runtimePort: 9002,
        first: 9001,
        last: 9005,
      });
    });
  });

  describe('set', () => {
    it('throws NotFoundException if project does not exist', async () => {
      prisma.project.findUnique.mockResolvedValue(null);
      await expect(service.set('p-missing', 9002)).rejects.toThrow(NotFoundException);
    });

    it('clears port when port is null', async () => {
      prisma.project.findUnique.mockResolvedValue({ id: 'p-1', runtimePort: 9002 });
      prisma.project.update.mockResolvedValue({ runtimePort: null });

      const res = await service.set('p-1', null);
      expect(res).toEqual({
        runtimePort: null,
        first: 9001,
        last: 9005,
      });
      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: 'p-1' },
        data: { runtimePort: null },
      });
    });

    it('throws BadRequestException if feature is disabled', async () => {
      const disabledService = createService(null, null);
      prisma.project.findUnique.mockResolvedValue({ id: 'p-1', runtimePort: null });
      await expect(disabledService.set('p-1', 9002)).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException if port is outside configured range', async () => {
      prisma.project.findUnique.mockResolvedValue({ id: 'p-1', runtimePort: null });
      await expect(service.set('p-1', 9000)).rejects.toThrow(BadRequestException);
      await expect(service.set('p-1', 9006)).rejects.toThrow(BadRequestException);
    });

    it('throws ConflictException if port is taken by another project', async () => {
      prisma.project.findUnique.mockResolvedValue({ id: 'p-1', runtimePort: null });
      prisma.project.findFirst.mockResolvedValue({ id: 'p-2', name: 'Project Beta' });

      await expect(service.set('p-1', 9002)).rejects.toThrow(ConflictException);
      await expect(service.set('p-1', 9002)).rejects.toThrow('Project Beta');
    });

    it('updates and returns port on success', async () => {
      prisma.project.findUnique.mockResolvedValue({ id: 'p-1', runtimePort: null });
      prisma.project.findFirst.mockResolvedValue(null);
      prisma.project.update.mockResolvedValue({ runtimePort: 9002 });

      const res = await service.set('p-1', 9002);
      expect(res).toEqual({
        runtimePort: 9002,
        first: 9001,
        last: 9005,
      });
      expect(prisma.project.update).toHaveBeenCalledWith({
        where: { id: 'p-1' },
        data: { runtimePort: 9002 },
        select: { runtimePort: true },
      });
    });
  });

  describe('findProjectByPort', () => {
    it('queries project by runtimePort', async () => {
      prisma.project.findUnique.mockResolvedValue({
        id: 'p-1',
        name: 'Alpha',
        runtimePort: 9002,
      });
      const res = await service.findProjectByPort(9002);
      expect(res).toEqual({ id: 'p-1', name: 'Alpha', runtimePort: 9002 });
      expect(prisma.project.findUnique).toHaveBeenCalledWith({
        where: { runtimePort: 9002 },
        select: { id: true, name: true, runtimePort: true },
      });
    });
  });
});
