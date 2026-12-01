import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PrismaService } from '../../../database/prisma.service';
import type { ModelAssetsService } from '../model-assets.service';
import { storeGeneratedModel } from './store-generated';

async function setup(existingBytes?: Uint8Array) {
  const dir = await mkdtemp(join(tmpdir(), 'gen-'));
  const file = join(dir, 'old.glb');
  if (existingBytes) await writeFile(file, existingBytes);
  const existing = existingBytes
    ? {
        id: 'a1',
        name: 'Tank T1.glb',
        url: '/uploads/projects/p/assets/old.glb',
      }
    : null;
  const prisma = {
    projectAsset: { findFirst: jest.fn().mockResolvedValue(existing) },
  };
  const assets = {
    modelFile: jest.fn().mockResolvedValue({ file }),
    store: jest.fn().mockResolvedValue({
      id: 'a2',
      name: 'Tank T1.glb',
      url: '/uploads/projects/p/assets/new.glb',
    }),
  };
  const run = (glb: Uint8Array) =>
    storeGeneratedModel(
      assets as unknown as ModelAssetsService,
      prisma as unknown as PrismaService,
      'p',
      'Tank T1',
      glb,
    );
  return { prisma, assets, run };
}

describe('storeGeneratedModel', () => {
  it('reuses the newest model of that name when the bytes match', async () => {
    const { assets, prisma, run } = await setup(new Uint8Array([1, 2, 3]));
    await expect(run(new Uint8Array([1, 2, 3]))).resolves.toMatchObject({
      id: 'a1',
      reused: true,
    });
    expect(prisma.projectAsset.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { projectId: 'p', kind: 'MODEL3D', name: 'Tank T1.glb' },
      }),
    );
    expect(assets.store).not.toHaveBeenCalled();
  });

  it('stores a new model when the sizes changed or none exists', async () => {
    for (const existing of [new Uint8Array([9]), undefined]) {
      const { assets, run } = await setup(existing);
      await expect(run(new Uint8Array([1, 2, 3]))).resolves.toMatchObject({
        id: 'a2',
        reused: false,
      });
      expect(assets.store).toHaveBeenCalledWith(
        'p',
        'Tank T1.glb',
        new Uint8Array([1, 2, 3]),
        'medium',
        undefined,
      );
    }
  });
});
