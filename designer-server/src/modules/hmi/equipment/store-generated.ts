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

/**
 * Generator settings (`asset.extras.fineEquipment`) of a GLB this generator
 * wrote, so a stored model can be built again for its signals and ports.
 */
export function readEquipmentTag(
  glb: Uint8Array,
): { kind: string; params: Record<string, unknown> } | undefined {
  const bytes = Buffer.from(glb.buffer, glb.byteOffset, glb.byteLength);
  if (bytes.length < 20 || bytes.toString('latin1', 0, 4) !== 'glTF')
    return undefined;
  const length = bytes.readUInt32LE(12);
  if (bytes.readUInt32LE(16) !== 0x4e4f534a || 20 + length > bytes.length)
    return undefined;
  try {
    const json = JSON.parse(bytes.toString('utf8', 20, 20 + length)) as {
      asset?: { extras?: { fineEquipment?: unknown } };
    };
    const tag = json.asset?.extras?.fineEquipment as
      { kind?: unknown; params?: unknown } | undefined;
    if (
      typeof tag?.kind !== 'string' ||
      !tag.params ||
      typeof tag.params !== 'object' ||
      Array.isArray(tag.params)
    )
      return undefined;
    return { kind: tag.kind, params: tag.params as Record<string, unknown> };
  } catch {
    return undefined;
  }
}
