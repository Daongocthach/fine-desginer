import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import {
  MAX_SYMBOL_WIDGETS,
  ProjectSymbolsService,
  validateSymbolDefinition,
} from './project-symbols.service';

describe('ProjectSymbolsService', () => {
  const definition = {
    width: 200,
    height: 80,
    widgets: [{ id: 'a', type: 'PANEL', x: 0, y: 0 }],
  };
  const symbols = {
    findMany: jest.fn(),
    findFirst: jest.fn(),
    findUniqueOrThrow: jest.fn(),
    create: jest.fn(),
    updateMany: jest.fn(),
    deleteMany: jest.fn(),
  };
  const service = new ProjectSymbolsService({
    projectSymbol: symbols,
  } as unknown as PrismaService);

  beforeEach(() => jest.resetAllMocks());

  it('validates the definition shape', () => {
    expect(() => validateSymbolDefinition(definition)).not.toThrow();
    expect(() => validateSymbolDefinition({ ...definition, width: 0 })).toThrow(
      BadRequestException,
    );
    expect(() =>
      validateSymbolDefinition({ ...definition, widgets: [] }),
    ).toThrow(BadRequestException);
    expect(() =>
      validateSymbolDefinition({ ...definition, widgets: [{ x: 1 }] }),
    ).toThrow(BadRequestException);
    expect(() =>
      validateSymbolDefinition({
        ...definition,
        widgets: Array.from({ length: MAX_SYMBOL_WIDGETS + 1 }, () => ({
          type: 'TEXT',
        })),
      }),
    ).toThrow(BadRequestException);
  });

  it('creates a symbol with trimmed texts', async () => {
    symbols.create.mockResolvedValue({ id: 's' });
    await service.create('project', {
      name: '  Pump card ',
      category: ' ',
      definition,
    });
    expect(symbols.create).toHaveBeenCalledWith({
      data: {
        projectId: 'project',
        name: 'Pump card',
        category: null,
        description: null,
        definition,
      },
    });
  });

  it('reports a duplicate name as a conflict', async () => {
    symbols.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    await expect(
      service.create('project', { name: 'Card', definition }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects stale and unknown updates', async () => {
    symbols.findFirst.mockResolvedValue(null);
    await expect(
      service.update('project', 's', { name: 'Card', definition, revision: 1 }),
    ).rejects.toBeInstanceOf(NotFoundException);

    symbols.findFirst.mockResolvedValue({ id: 's' });
    symbols.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      service.update('project', 's', { name: 'Card', definition, revision: 1 }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('only deletes symbols of the project', async () => {
    symbols.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.remove('project', 's')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(symbols.deleteMany).toHaveBeenCalledWith({
      where: { id: 's', projectId: 'project' },
    });
  });
});
