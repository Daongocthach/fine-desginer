import { readFile } from 'node:fs/promises';
import type { PrismaService } from '../../../database/prisma.service';
import type { ModelAssetsService } from '../model-assets.service';

/**
 * Stores a generated GLB as the project model `<name>.glb`. The newest model
 * of that name is reused when its bytes are the same, so generating the same
 * equipment twice does not pile up copies; other bytes make a new model of
 * that name (the newest wins when it is looked up by name).
 */
export async function storeGeneratedModel(
  assets: ModelAssetsService,
  prisma: PrismaService,
  projectId: string,
  name: string,
  glb: Uint8Array,
): Promise<{ id: string; name: string; url: string; reused: boolean }> {
  const fileName = `${name}.glb`;
  const assetName =
    fileName.replace(/[^\p{L}\p{N}._ -]/gu, '').slice(0, 200) || 'model';
  const existing = await prisma.projectAsset.findFirst({
    where: { projectId, kind: 'MODEL3D', name: assetName },
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, url: true },
  });
  const stored = existing && (await assets.modelFile(projectId, existing.url));
  if (existing && stored) {
    const bytes = await readFile(stored.file).catch(() => undefined);
    if (bytes && Buffer.compare(bytes, glb) === 0)
      return { ...existing, reused: true };
  }
  const asset = await assets.store(
    projectId,
    fileName,
    glb,
    'medium',
    undefined,
  );
  return { id: asset.id, name: asset.name, url: asset.url, reused: false };
}
