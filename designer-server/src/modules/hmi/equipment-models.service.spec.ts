import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../../database/prisma.service';
import { EquipmentModelsService } from './equipment-models.service';
import type { ModelAssetsService } from './model-assets.service';

function setup() {
  const prisma = {
    projectAsset: { findFirst: jest.fn().mockResolvedValue(null) },
  };
  const assets = {
    modelFile: jest.fn(),
    store: jest.fn((_projectId: string, fileName: string) =>
      Promise.resolve({
        id: 'a1',
        name: fileName,
        url: `/uploads/projects/p/assets/${fileName}`,
      }),
    ),
  };
  const service = new EquipmentModelsService(
    prisma as unknown as PrismaService,
    assets as unknown as ModelAssetsService,
  );
  return { service, assets };
}

describe('EquipmentModelsService', () => {
  it('lists every kind with its category and params, without custom', () => {
    const { kinds } = setup().service.catalog();
    const tank = kinds.find((kind) => kind.kind === 'tank')!;
    expect(tank.category).toBe('process');
    expect(tank.params.map((param) => param.key)).toContain('diameter');
    expect(kinds.map((kind) => kind.kind)).toEqual(
      expect.arrayContaining(['pipe', 'elbow', 'tee', 'stack_light']),
    );
    expect(kinds.map((kind) => kind.kind)).not.toContain('custom');
  });

  it('generates, stores and answers signals and ports', async () => {
    const { service, assets } = setup();
    const result = await service.generate('p', {
      kind: 'tank',
      params: { diameter: 2 },
    });
    expect(result).toMatchObject({
      kind: 'tank',
      category: 'process',
      params: { diameter: 2, head: 'dished' },
      reused: false,
      url: expect.stringMatching(/^\/uploads\/projects\/p\/assets\//),
    });
    expect(result.name).toMatch(/^tank 2x[\d.]+x[\d.]+m [0-9a-f]{6}\.glb$/);
    expect(result.signals).toEqual([
      expect.objectContaining({ key: 'level', kind: 'level', part: 'Liquid' }),
    ]);
    expect(result.ports.map((port) => port.name)).toContain('outlet');
    expect(result.parts).toContain('Liquid');
    const [, , glb] = assets.store.mock.calls[0] as unknown as [
      string,
      string,
      Uint8Array,
    ];
    expect(Buffer.from(glb).toString('latin1', 0, 4)).toBe('glTF');

    // Other params get another name; a given name wins.
    const other = await service.generate('p', {
      kind: 'tank',
      params: { diameter: 2, color: '#ff0000' },
    });
    expect(other.name).not.toBe(result.name);
    const named = await service.generate('p', {
      kind: 'pump',
      name: 'Feed pump',
    });
    expect(named.name).toBe('Feed pump.glb');
  });

  it('rejects unknown kinds, custom and wrong params as bad requests', async () => {
    const { service } = setup();
    await expect(service.generate('p', { kind: 'boiler' })).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.generate('p', { kind: 'custom' })).rejects.toThrow(
      BadRequestException,
    );
    await expect(
      service.generate('p', { kind: 'tank', params: { diameter: 999 } }),
    ).rejects.toThrow(BadRequestException);
  });
});
